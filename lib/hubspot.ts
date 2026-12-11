import { config, features } from "./config";
import { CONTACT_FIELDS, LIFECYCLE_ORDER, type ContactProps } from "./fields";

export { CONTACT_FIELDS, LIFECYCLE_ORDER, type ContactProps };

// HubSpot default association type IDs
const EMAIL_TO_CONTACT = 198;
const NOTE_TO_CONTACT = 202;

export class HubSpotError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function hs<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${config.hubspot.baseUrl}${path}`, {
    ...init,
    headers: {
      Authorization: `Bearer ${config.hubspot.token}`,
      "Content-Type": "application/json",
      ...(init.headers || {}),
    },
    cache: "no-store",
  });
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    const msg = data?.message || `HubSpot request failed (${res.status})`;
    throw new HubSpotError(msg, res.status);
  }
  return data as T;
}

type HsObject = { id: string; properties: Record<string, string | null> };

export async function findContactByEmail(email: string) {
  if (!features.hubspot()) return null;
  const data = await hs<{ results: HsObject[] }>("/crm/v3/objects/contacts/search", {
    method: "POST",
    body: JSON.stringify({
      filterGroups: [{ filters: [{ propertyName: "email", operator: "EQ", value: email }] }],
      properties: ["email", ...CONTACT_FIELDS.map((f) => f.property)],
      limit: 1,
    }),
  });
  const hit = data.results?.[0];
  if (!hit) return null;
  const props: ContactProps = {};
  for (const f of CONTACT_FIELDS) {
    const v = hit.properties[f.property];
    if (v) props[f.property] = v;
  }
  return { id: hit.id, properties: props };
}

export async function upsertContact(email: string, props: ContactProps, existingId?: string | null) {
  const clean = Object.fromEntries(Object.entries(props).filter(([, v]) => v !== undefined && v !== ""));
  if (existingId) {
    if (Object.keys(clean).length) {
      await hs(`/crm/v3/objects/contacts/${existingId}`, {
        method: "PATCH",
        body: JSON.stringify({ properties: clean }),
      });
    }
    return existingId;
  }
  try {
    const created = await hs<HsObject>("/crm/v3/objects/contacts", {
      method: "POST",
      body: JSON.stringify({ properties: { email, ...clean } }),
    });
    return created.id;
  } catch (err) {
    // Created by someone else since triage: find it and update instead.
    if (err instanceof HubSpotError && err.status === 409) {
      const found = await findContactByEmail(email);
      if (found) return upsertContact(email, props, found.id);
    }
    throw err;
  }
}

export async function createNote(contactId: string, html: string) {
  await hs("/crm/v3/objects/notes", {
    method: "POST",
    body: JSON.stringify({
      properties: { hs_note_body: html, hs_timestamp: new Date().toISOString() },
      associations: [
        { to: { id: contactId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: NOTE_TO_CONTACT }] },
      ],
    }),
  });
}

export async function logEmail(
  contactId: string,
  email: {
    direction: "EMAIL" | "INCOMING_EMAIL";
    subject: string;
    text: string;
    from: { email: string; name?: string };
    to: { email: string; name?: string };
    timestamp?: Date;
  },
) {
  const person = (p: { email: string; name?: string }) => {
    const [firstName = "", ...rest] = (p.name || "").split(" ");
    return { email: p.email, firstName, lastName: rest.join(" ") };
  };
  await hs("/crm/v3/objects/emails", {
    method: "POST",
    body: JSON.stringify({
      properties: {
        hs_timestamp: (email.timestamp || new Date()).toISOString(),
        hs_email_direction: email.direction,
        hs_email_status: "SENT",
        hs_email_subject: email.subject,
        hs_email_text: email.text,
        hs_email_headers: JSON.stringify({
          from: person(email.from),
          to: [person(email.to)],
          cc: [],
          bcc: [],
        }),
      },
      associations: [
        { to: { id: contactId }, types: [{ associationCategory: "HUBSPOT_DEFINED", associationTypeId: EMAIL_TO_CONTACT }] },
      ],
    }),
  });
}

let cachedPortalId: string | null = config.hubspot.portalId || null;

export async function getPortalId() {
  if (cachedPortalId || !features.hubspot()) return cachedPortalId;
  try {
    const data = await hs<{ portalId: number }>("/account-info/v3/details");
    cachedPortalId = String(data.portalId);
  } catch {
    cachedPortalId = null;
  }
  return cachedPortalId;
}

export async function contactUrl(contactId: string | null) {
  if (!contactId) return null;
  const portal = await getPortalId();
  return portal ? `https://app.hubspot.com/contacts/${portal}/record/0-1/${contactId}` : null;
}

/** HubSpot rejects moving lifecycle stage backwards, so never propose that. */
export function isForwardLifecycle(current: string | undefined, proposed: string | undefined) {
  if (!proposed) return false;
  if (!current) return true;
  if (proposed === "other") return false; // never demote an existing contact to "other"
  const a = LIFECYCLE_ORDER.indexOf(current);
  const b = LIFECYCLE_ORDER.indexOf(proposed);
  if (a === -1 || b === -1) return current !== proposed;
  return b > a;
}
