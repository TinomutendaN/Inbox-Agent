import type { Email } from "@prisma/client";
import { config, features } from "./config";
import { db, logActivity } from "./db";
import { triageEmail } from "./ai";
import {
  CONTACT_FIELDS,
  type ContactProps,
  createNote,
  findContactByEmail,
  isForwardLifecycle,
  logEmail,
  upsertContact,
} from "./hubspot";
import { isSampleAddress, sendWithResend } from "./mailer";
import { getConnection, sendGmailReply } from "./gmail";
import { canSee, type Viewer } from "./session";
import { consume, getUsage, usageKey } from "./usage";
import { CATEGORY_LABELS } from "./fields";

export class WorkflowError extends Error {
  constructor(message: string, public status = 400) {
    super(message);
  }
}

async function loadVisible(id: string, viewer: Viewer) {
  const email = await db.email.findUnique({ where: { id } });
  if (!email || !canSee(viewer, email)) throw new WorkflowError("Email not found.", 404);
  return email;
}

function errorMessage(err: unknown) {
  return err instanceof Error ? err.message : String(err);
}

/* ------------------------------------------------------------------ */
/* Triage: Claude reads the email and proposes everything. Nothing is  */
/* written to HubSpot or sent at this stage.                           */
/* ------------------------------------------------------------------ */

export async function runTriage(id: string, viewer: Viewer) {
  const email = await loadVisible(id, viewer);
  if (!features.ai()) throw new WorkflowError("Add ANTHROPIC_API_KEY to turn on AI triage.", 503);
  if (!["NEW", "AWAITING_APPROVAL", "FAILED"].includes(email.status)) {
    throw new WorkflowError("This email has already been handled.");
  }

  if (!viewer.isOperator) {
    if (!(await consume(usageKey("ai", viewer.visitorId), config.limits.aiPerVisitorPerDay))) {
      throw new WorkflowError("You've reached today's AI limit for this demo. Try again tomorrow.", 429);
    }
    if (!(await consume(usageKey("ai"), config.limits.aiPerDay))) {
      throw new WorkflowError("The demo has reached today's AI limit. Try again tomorrow.", 429);
    }
  }

  let existing: Awaited<ReturnType<typeof findContactByEmail>> = null;
  try {
    existing = await findContactByEmail(email.fromEmail);
  } catch (err) {
    await logActivity(email.id, "ERROR", `HubSpot lookup failed: ${errorMessage(err)}`);
  }

  const t = await triageEmail({
    fromName: email.fromName,
    fromEmail: email.fromEmail,
    subject: email.subject,
    body: email.body,
    existingContact: existing?.properties ?? null,
  });

  const proposed: ContactProps = {};
  for (const [k, v] of Object.entries(t.contact)) {
    if (v && v.trim()) proposed[k as keyof ContactProps] = v.trim();
  }
  if (t.lifecyclestage && isForwardLifecycle(existing?.properties.lifecyclestage, t.lifecyclestage)) {
    proposed.lifecyclestage = t.lifecyclestage;
  }
  if (t.lead_status) proposed.hs_lead_status = t.lead_status;

  const needsReply = t.category === "spam" ? false : t.needs_reply;

  await db.email.update({
    where: { id: email.id },
    data: {
      status: "AWAITING_APPROVAL",
      category: t.category,
      priority: t.priority,
      sentiment: t.sentiment,
      summary: t.summary,
      reasoning: t.reasoning,
      needsReply,
      proposedContact: proposed,
      currentContact: existing?.properties ?? {},
      hubspotContactId: existing?.id ?? null,
      draftSubject: needsReply ? t.reply_subject || `Re: ${email.subject}` : null,
      draftBody: needsReply ? t.reply_body : null,
      error: null,
    },
  });
  await logActivity(
    email.id,
    "AI",
    `Sorted as ${CATEGORY_LABELS[t.category]} (${t.priority} priority)${needsReply ? " and drafted a reply" : ", no reply needed"}.`,
  );
  return db.email.findUnique({ where: { id: email.id } });
}

/* ------------------------------------------------------------------ */
/* Delivery plan: what "send" will actually do for this email.         */
/* ------------------------------------------------------------------ */

export type DeliveryPlan = {
  mode: "gmail" | "resend" | "log_only" | "blocked";
  to: string;
  note: string;
};

export async function planDelivery(email: Email, viewer: Viewer): Promise<DeliveryPlan> {
  const to = email.fromEmail;
  if (email.source === "GMAIL") {
    if (!viewer.isOperator) return { mode: "blocked", to, note: "Only the operator can reply from the connected Gmail inbox." };
    const conn = await getConnection();
    if (!conn) return { mode: "blocked", to, note: "Gmail is no longer connected. Reconnect it to reply." };
    return { mode: "gmail", to, note: `Sends from ${conn.email} in the same Gmail thread.` };
  }
  if (isSampleAddress(to)) {
    return { mode: "log_only", to, note: "Sample address: the approved reply is saved to HubSpot but not delivered." };
  }
  if (!features.resend()) {
    return { mode: "log_only", to, note: "Email sending isn't set up yet, so the reply is saved to HubSpot only." };
  }
  if (!viewer.isOperator) {
    const total = await getUsage(usageKey("send"));
    const forRecipient = await getUsage(usageKey("send", to.toLowerCase()));
    if (total >= config.limits.sendPerDay || forRecipient >= config.limits.sendPerRecipientPerDay) {
      return { mode: "log_only", to, note: "Today's demo sending limit is reached, so the reply is saved to HubSpot only." };
    }
  }
  return { mode: "resend", to, note: `Sends a real email to ${to}.` };
}

const DEMO_FOOTER = () =>
  `\n\n--\nThis reply was drafted by AI and approved by a person in the ${config.appName} demo. You got it because your address was entered in the demo.`;

/* ------------------------------------------------------------------ */
/* Approval: the only path that writes to HubSpot or sends email.      */
/* ------------------------------------------------------------------ */

export type ApprovalInput = {
  subject: string;
  body: string;
  contact: ContactProps;
  sendReply: boolean;
};

const ALLOWED_PROPS = new Set<string>(CONTACT_FIELDS.map((f) => f.property));

export async function approve(id: string, viewer: Viewer, input: ApprovalInput) {
  const email = await loadVisible(id, viewer);
  if (!["AWAITING_APPROVAL", "FAILED"].includes(email.status)) {
    throw new WorkflowError("This email has already been handled.");
  }
  if (input.sendReply && (!input.subject.trim() || !input.body.trim())) {
    throw new WorkflowError("The reply needs a subject and a message.");
  }

  const actor = viewer.isOperator ? "operator" : "demo visitor";
  const contact: ContactProps = {};
  for (const [k, v] of Object.entries(input.contact || {})) {
    if (ALLOWED_PROPS.has(k) && typeof v === "string" && v.trim()) contact[k as keyof ContactProps] = v.trim().slice(0, 200);
  }

  const plan = input.sendReply ? await planDelivery(email, viewer) : null;
  if (plan?.mode === "blocked") throw new WorkflowError(plan.note, 403);

  await db.email.update({
    where: { id },
    data: {
      // once a reply has gone out, the record keeps exactly what was sent
      ...(email.sentAt
        ? {}
        : { finalSubject: input.sendReply ? input.subject : null, finalBody: input.sendReply ? input.body : null }),
      approvedBy: actor,
      approvedAt: new Date(),
      error: null,
    },
  });
  await logActivity(id, "HUMAN", `Approved by ${actor}${input.sendReply ? " with reply" : " (CRM update only)"}.`);

  let contactId = email.hubspotContactId;

  try {
    /* 1. HubSpot: contact, inbound email and AI note */
    if (!email.crmSyncedAt) {
      if (features.hubspot()) {
        const fresh = await findContactByEmail(email.fromEmail);
        if (contact.lifecyclestage && !isForwardLifecycle(fresh?.properties.lifecyclestage, contact.lifecyclestage)) {
          delete contact.lifecyclestage;
        }
        contactId = await upsertContact(email.fromEmail, contact, fresh?.id);
        await logActivity(
          id,
          "CRM",
          `${fresh ? "Updated" : "Created"} HubSpot contact${Object.keys(contact).length ? `: ${Object.keys(contact).join(", ")}` : ""}.`,
        );
        await logEmail(contactId, {
          direction: "INCOMING_EMAIL",
          subject: email.subject,
          text: email.body,
          from: { email: email.fromEmail, name: email.fromName },
          to: { email: config.business.inboxEmail, name: config.business.name },
          timestamp: email.receivedAt,
        });
        await createNote(
          contactId,
          `<p><strong>AI triage</strong> (approved by ${actor})</p><p>Category: ${CATEGORY_LABELS[email.category || "other"]}<br/>Priority: ${email.priority}<br/>Sentiment: ${email.sentiment}</p><p>${escapeHtml(email.summary || "")}</p>`,
        );
        await logActivity(id, "CRM", "Logged the inbound email and an AI summary note on the contact timeline.");
      } else {
        await logActivity(id, "SYSTEM", "HubSpot isn't connected, so the CRM step was skipped.");
      }
      await db.email.update({ where: { id }, data: { crmSyncedAt: new Date(), hubspotContactId: contactId } });
    }

    /* 2. Reply */
    if (!input.sendReply) {
      await db.email.update({ where: { id }, data: { status: email.category === "spam" ? "DISMISSED" : "CRM_UPDATED" } });
      return db.email.findUnique({ where: { id } });
    }

    let delivered = Boolean(email.sentAt); // a retry never sends twice
    let body = email.sentAt ? email.finalBody || input.body : input.body;
    const replySubject = email.sentAt ? email.finalSubject || input.subject : input.subject;
    if (delivered) {
      plan!.mode = "log_only";
    } else if (plan!.mode === "resend") {
      if (!viewer.isOperator) {
        const okTotal = await consume(usageKey("send"), config.limits.sendPerDay);
        const okRecipient = okTotal && (await consume(usageKey("send", plan!.to.toLowerCase()), config.limits.sendPerRecipientPerDay));
        if (!okTotal || !okRecipient) {
          plan!.mode = "log_only";
          plan!.note = "Today's demo sending limit is reached, so the reply is saved to HubSpot only.";
        } else {
          body = input.body + DEMO_FOOTER();
        }
      }
    }

    if (plan!.mode === "resend") {
      await sendWithResend({ to: plan!.to, subject: input.subject, text: body });
      delivered = true;
    } else if (plan!.mode === "gmail") {
      await sendGmailReply({
        to: plan!.to,
        subject: input.subject,
        text: body,
        threadId: email.threadId,
        inReplyTo: email.messageIdHeader,
      });
      delivered = true;
    }

    if (delivered && !email.sentAt) {
      await db.email.update({ where: { id }, data: { sentAt: new Date(), status: "SENT", deliveryNote: `Delivered to ${plan!.to}` } });
      await logActivity(id, "SEND", `Reply sent to ${plan!.to}${plan!.mode === "gmail" ? " from Gmail" : ""}.`);
    } else if (delivered) {
      await db.email.update({ where: { id }, data: { status: "SENT" } });
    } else {
      await db.email.update({ where: { id }, data: { status: "LOGGED", deliveryNote: plan!.note } });
      await logActivity(id, "SEND", plan!.note);
    }

    /* 3. Log the reply in HubSpot */
    if (features.hubspot() && contactId) {
      if (delivered) {
        await logEmail(contactId, {
          direction: "EMAIL",
          subject: replySubject,
          text: body,
          from: { email: config.business.inboxEmail, name: config.business.senderName },
          to: { email: email.fromEmail, name: email.fromName },
        });
      } else {
        await createNote(
          contactId,
          `<p><strong>Approved reply (not delivered)</strong></p><p>${escapeHtml(plan!.note)}</p><p><strong>${escapeHtml(input.subject)}</strong></p><p>${escapeHtml(input.body).replace(/\n/g, "<br/>")}</p>`,
        );
      }
      await logActivity(id, "CRM", "Logged the reply on the HubSpot contact timeline.");
    }

    return db.email.findUnique({ where: { id } });
  } catch (err) {
    const message = errorMessage(err);
    await db.email.update({ where: { id }, data: { status: "FAILED", error: message } });
    await logActivity(id, "ERROR", message);
    throw new WorkflowError(`Something failed: ${message}. You can retry; finished steps won't repeat.`, 502);
  }
}

export async function dismiss(id: string, viewer: Viewer) {
  const email = await loadVisible(id, viewer);
  if (["SENT", "LOGGED", "CRM_UPDATED"].includes(email.status)) throw new WorkflowError("This email has already been handled.");
  await db.email.update({ where: { id }, data: { status: "DISMISSED" } });
  await logActivity(id, "HUMAN", `${email.category === "spam" ? "Marked as spam" : "Dismissed"}. Nothing was sent or saved to HubSpot.`);
  return db.email.findUnique({ where: { id } });
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
