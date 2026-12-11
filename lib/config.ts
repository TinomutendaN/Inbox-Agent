// Central place for every setting. Rename the app by changing APP_NAME in .env.

function int(value: string | undefined, fallback: number) {
  const n = Number.parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 0 ? n : fallback;
}

export const config = {
  appName: process.env.NEXT_PUBLIC_APP_NAME || "Inbox Agent",
  appUrl: (process.env.APP_URL || "http://localhost:3000").replace(/\/$/, ""),

  business: {
    name: process.env.BUSINESS_NAME || "Brightleaf Digital",
    description:
      process.env.BUSINESS_DESCRIPTION ||
      "A small digital marketing agency offering SEO, paid ads (Google and Meta), website design and monthly marketing retainers for small and medium businesses. Retainers start at $1,500 per month. Discovery calls are free and last 30 minutes.",
    senderName: process.env.SENDER_NAME || "Alex from Brightleaf Digital",
    bookingLink: process.env.BOOKING_LINK || "",
    inboxEmail: process.env.INBOX_EMAIL || "hello@brightleaf.example.com",
  },

  // A real person added to the sample inbox, so approving their email sends a real reply.
  demoSender: {
    name: process.env.DEMO_SENDER_NAME || "",
    email: (process.env.DEMO_SENDER_EMAIL || "").trim().toLowerCase(),
  },

  openai: {
    apiKey: process.env.OPENAI_API_KEY || "",
    model: process.env.OPENAI_MODEL || "gpt-4.1",
    baseUrl: (process.env.OPENAI_BASE_URL || "https://api.openai.com/v1").replace(/\/$/, ""),
  },

  hubspot: {
    token: process.env.HUBSPOT_TOKEN || "",
    baseUrl: (process.env.HUBSPOT_BASE_URL || "https://api.hubapi.com").replace(/\/$/, ""),
    portalId: process.env.HUBSPOT_PORTAL_ID || "",
  },

  resend: {
    apiKey: process.env.RESEND_API_KEY || "",
    from: process.env.RESEND_FROM || "",
    baseUrl: (process.env.RESEND_BASE_URL || "https://api.resend.com").replace(/\/$/, ""),
  },

  google: {
    clientId: process.env.GOOGLE_CLIENT_ID || "",
    clientSecret: process.env.GOOGLE_CLIENT_SECRET || "",
  },

  security: {
    adminPasscode: process.env.ADMIN_PASSCODE || "",
    sessionSecret: process.env.SESSION_SECRET || "change-me",
  },

  limits: {
    aiPerDay: int(process.env.AI_DAILY_LIMIT, 150),
    aiPerVisitorPerDay: int(process.env.AI_VISITOR_DAILY_LIMIT, 20),
    sendPerDay: int(process.env.SEND_DAILY_LIMIT, 25),
    sendPerRecipientPerDay: int(process.env.SEND_RECIPIENT_DAILY_LIMIT, 3),
    gmailSyncCount: int(process.env.GMAIL_SYNC_COUNT, 10),
  },
};

export const features = {
  ai: () => Boolean(config.openai.apiKey),
  hubspot: () => Boolean(config.hubspot.token),
  resend: () => Boolean(config.resend.apiKey && config.resend.from),
  gmail: () => Boolean(config.google.clientId && config.google.clientSecret),
  operatorLogin: () => Boolean(config.security.adminPasscode),
};
