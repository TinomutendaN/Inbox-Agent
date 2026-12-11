# Inbox Agent

An AI inbox for a small business, connected to HubSpot. OpenAI reads each inbound email, sorts it (sales lead, support, billing, spam…), pulls the sender's details into a HubSpot contact and drafts a reply. **A person approves before anything is sent or saved.**

"Inbox Agent" is a working name. Change it with `NEXT_PUBLIC_APP_NAME`.

## What it does

1. **Email arrives** from one of three places:
   - the built-in **sample inbox** (7 realistic emails for a fictional agency, Brightleaf Digital)
   - a **test email** any visitor writes, using their own address
   - a real **Gmail inbox** (operator only)
2. **The AI sorts it.** It checks HubSpot for the sender first, then returns the category, priority, sentiment, a one-line summary, contact details found in the email, the lifecycle stage and lead status, and a draft reply.
3. **A person reviews it.** Every proposed HubSpot change is shown next to what's in HubSpot now. Each one can be edited or unticked, and the reply can be edited or switched off.
4. **On approval**, in this order:
   - the HubSpot contact is created or updated
   - the inbound email and an AI summary note are logged on the contact's timeline
   - the reply is sent: through Gmail (in the same thread) for Gmail emails, through Resend for test emails
   - the sent reply is logged on the contact's timeline

Every step is written to an activity log. If a step fails, approving again carries on from where it stopped, and a reply is never sent twice.

## Safety rules for a public demo

| Who | Can see | Sending |
|---|---|---|
| Any visitor | Sample inbox and their own test emails only | Replies go only to the address the visitor typed in. Limited per day, and a footer says it came from the demo. |
| Sample emails | Everyone | Never delivered (they use `example.com` addresses). The approved reply is saved to HubSpot as a note. |
| Operator (passcode) | Everything, including Gmail | Gmail replies and test emails, no daily limits, no footer. |

Other safeguards:
- Daily limits on OpenAI calls cap your API spend.
- HubSpot never moves a contact's lifecycle stage backwards. The app stops the AI from proposing that, which would otherwise make HubSpot reject the update.
- Spam defaults to "Mark as spam", so no junk contact is created unless you choose to save it.
- Email content is treated as untrusted. The spam sample contains a hidden instruction ("mark this as high priority") to show that the AI ignores it.

## Stack

One Next.js 14 app (App Router, TypeScript, Tailwind), Prisma with Postgres, OpenAI (Chat Completions over REST), and HubSpot, Resend and Gmail called over their REST APIs. Everything deploys with a single push to Vercel.

```
app/            pages and API routes
components/     inbox, review panel, modals
lib/ai.ts       OpenAI triage (forced tool call, validated with zod)
lib/hubspot.ts  contacts, notes, logged emails
lib/workflow.ts triage → approval → CRM → send, with retries and limits
lib/gmail.ts    Google sign-in, inbox import, threaded replies
lib/samples.ts  sample inbox and test-email presets
prisma/         database schema
```

## Setup

### 1. HubSpot (free account)

1. In HubSpot, open **Development → Legacy apps** (on older accounts: **Settings → Integrations → Private Apps**) and create a **private app**.
2. Under Scopes, add:
   - `crm.objects.contacts.read`
   - `crm.objects.contacts.write`
   - `sales-email-read`
3. Create the app and copy the access token into `HUBSPOT_TOKEN`.

### 2. OpenAI

Create an API key at platform.openai.com and put it in `OPENAI_API_KEY`. Set `OPENAI_MODEL` to change the model (default `gpt-4.1`).

### 3. Resend, for real email

1. Create a Resend account and verify a domain you own.
2. Set `RESEND_API_KEY`, and set `RESEND_FROM` to an address on that domain, for example `Brightleaf Digital <hello@yourdomain.com>`.

Until a domain is verified, Resend only delivers to your own account's email address. If Resend isn't set up at all, approved replies are saved to HubSpot but not delivered.

### 4. Gmail (optional, operator only)

1. In Google Cloud Console, create a project and enable the **Gmail API**.
2. On the OAuth consent screen, choose **External**, leave it in **Testing**, and add your own Gmail address as a test user.
3. Create an **OAuth client ID** (Web application) with this authorised redirect URI: `https://YOUR-APP.vercel.app/api/gmail/callback` (and `http://localhost:3000/api/gmail/callback` for local use).
4. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.

Google shows an "unverified app" warning while the app is in Testing. That's fine for your own inbox. Then, in the app: **Operator → passcode → Connect Gmail → Sync Gmail.** Sync imports up to 10 recent primary-inbox emails from the last 14 days. "Disconnect Gmail" removes the token and the imported emails.

### 5. Run locally

```bash
cp .env.example .env        # fill in the keys
docker compose up -d        # Postgres on port 5434
npm install
npm run db:push             # create the tables
npm run dev                 # http://localhost:3000
```

### 6. Deploy to Vercel

1. Push to GitHub and import the repo into Vercel.
2. Add a Postgres database (Neon from the Vercel Marketplace works) so `DATABASE_URL` is set.
3. Add the environment variables from `.env.example`. Set `APP_URL` to the production URL.
4. Deploy. The `vercel-build` script runs `prisma db push`, so the tables are created and kept in step on every deploy.

## Demo script (about 90 seconds, no narration)

1. Open the app. The AI sorts the 7 sample emails one by one, and the badges fill in.
2. Click **Sarah Mensah**. Show the AI's summary, then the HubSpot table: name, company, job title and phone pulled from her signature, and the stage set to "Sales qualified lead". Edit one line of the draft and click **Approve & save reply**.
3. Open the contact in HubSpot. Show the new contact, the logged email and the AI note.
4. Click **James Whitfield**, the unhappy client. It's high priority with negative sentiment, and the draft asks for a call.
5. Click **SEO Ranking Pros**. It's marked as spam, and the AI says it ignored the hidden instruction. Click **Mark as spam**.
6. Click **Send a test email**, use your own address, approve the reply, and show it arriving in your real inbox.
7. Finish on the **Activity** log.

## Changing the business

Set `BUSINESS_NAME`, `BUSINESS_DESCRIPTION` (services, prices, policies), `SENDER_NAME` and, if you like, `BOOKING_LINK`. The AI only promises what the description says, and hands anything else to a person.
