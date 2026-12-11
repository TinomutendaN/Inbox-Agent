import { config } from "./config";
import { db } from "./db";

const SCOPES = [
  "openid",
  "email",
  "https://www.googleapis.com/auth/gmail.readonly",
  "https://www.googleapis.com/auth/gmail.send",
];

export function redirectUri() {
  return `${config.appUrl}/api/gmail/callback`;
}

export function authUrl(state: string) {
  const params = new URLSearchParams({
    client_id: config.google.clientId,
    redirect_uri: redirectUri(),
    response_type: "code",
    scope: SCOPES.join(" "),
    access_type: "offline",
    prompt: "consent",
    state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params}`;
}

async function tokenRequest(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.google.clientId,
      client_secret: config.google.clientSecret,
      ...body,
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error_description || "Google sign-in failed");
  return data as { access_token: string; refresh_token?: string; expires_in: number; id_token?: string };
}

export async function connectWithCode(code: string) {
  const tokens = await tokenRequest({ code, grant_type: "authorization_code", redirect_uri: redirectUri() });
  if (!tokens.refresh_token) throw new Error("Google did not return a refresh token. Remove the app's access in your Google account and connect again.");
  const info = await fetch("https://openidconnect.googleapis.com/v1/userinfo", {
    headers: { Authorization: `Bearer ${tokens.access_token}` },
  }).then((r) => r.json());
  const data = {
    email: String(info.email || "unknown"),
    accessToken: tokens.access_token,
    refreshToken: tokens.refresh_token,
    expiresAt: new Date(Date.now() + (tokens.expires_in - 60) * 1000),
  };
  await db.googleConnection.upsert({ where: { id: "default" }, create: { id: "default", ...data }, update: data });
  return data.email;
}

export async function getConnection() {
  return db.googleConnection.findUnique({ where: { id: "default" } });
}

async function accessToken() {
  const conn = await getConnection();
  if (!conn) throw new Error("Gmail is not connected.");
  if (conn.expiresAt > new Date()) return conn.accessToken;
  const tokens = await tokenRequest({ refresh_token: conn.refreshToken, grant_type: "refresh_token" });
  await db.googleConnection.update({
    where: { id: "default" },
    data: { accessToken: tokens.access_token, expiresAt: new Date(Date.now() + (tokens.expires_in - 60) * 1000) },
  });
  return tokens.access_token;
}

async function gmail<T>(path: string, init: RequestInit = {}): Promise<T> {
  const token = await accessToken();
  const res = await fetch(`https://gmail.googleapis.com/gmail/v1/users/me${path}`, {
    ...init,
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json", ...(init.headers || {}) },
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Gmail request failed (${res.status})`);
  return data as T;
}

type Part = { mimeType?: string; body?: { data?: string }; parts?: Part[]; headers?: { name: string; value: string }[] };

function decode(data?: string) {
  return data ? Buffer.from(data, "base64url").toString("utf8") : "";
}

function findBody(part: Part, mime: string): string {
  if (part.mimeType === mime && part.body?.data) return decode(part.body.data);
  for (const p of part.parts || []) {
    const found = findBody(p, mime);
    if (found) return found;
  }
  return "";
}

function htmlToText(html: string) {
  return html
    .replace(/<(style|script)[\s\S]*?<\/\1>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/p>/gi, "\n\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function parseFrom(value: string) {
  const m = value.match(/^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].trim() || m[2], email: m[2].trim().toLowerCase() };
  return { name: value.trim(), email: value.trim().toLowerCase() };
}

export type GmailMessage = {
  externalId: string;
  threadId: string;
  messageIdHeader: string | null;
  fromName: string;
  fromEmail: string;
  subject: string;
  body: string;
  receivedAt: Date;
};

export async function fetchRecentInbox(max: number): Promise<GmailMessage[]> {
  const q = "in:inbox newer_than:14d -category:promotions -category:social -category:updates -from:me";
  const list = await gmail<{ messages?: { id: string }[] }>(`/messages?maxResults=${max}&q=${encodeURIComponent(q)}`);
  const out: GmailMessage[] = [];
  for (const { id } of list.messages || []) {
    const msg = await gmail<{ id: string; threadId: string; internalDate: string; payload: Part }>(`/messages/${id}?format=full`);
    const headers = Object.fromEntries((msg.payload.headers || []).map((h) => [h.name.toLowerCase(), h.value]));
    const from = parseFrom(headers["from"] || "");
    const text = findBody(msg.payload, "text/plain") || htmlToText(findBody(msg.payload, "text/html"));
    out.push({
      externalId: msg.id,
      threadId: msg.threadId,
      messageIdHeader: headers["message-id"] || null,
      fromName: from.name,
      fromEmail: from.email,
      subject: headers["subject"] || "(no subject)",
      body: text.slice(0, 8000),
      receivedAt: new Date(Number(msg.internalDate)),
    });
  }
  return out;
}

function encodeHeader(value: string) {
  return /^[\x20-\x7e]*$/.test(value) ? value : `=?UTF-8?B?${Buffer.from(value).toString("base64")}?=`;
}

export async function sendGmailReply(opts: {
  to: string;
  subject: string;
  text: string;
  threadId?: string | null;
  inReplyTo?: string | null;
}) {
  const lines = [
    `To: ${opts.to}`,
    `Subject: ${encodeHeader(opts.subject)}`,
    "MIME-Version: 1.0",
    "Content-Type: text/plain; charset=UTF-8",
    "Content-Transfer-Encoding: base64",
  ];
  if (opts.inReplyTo) lines.push(`In-Reply-To: ${opts.inReplyTo}`, `References: ${opts.inReplyTo}`);
  const raw = `${lines.join("\r\n")}\r\n\r\n${Buffer.from(opts.text).toString("base64")}`;
  const sent = await gmail<{ id: string }>("/messages/send", {
    method: "POST",
    body: JSON.stringify({ raw: Buffer.from(raw).toString("base64url"), threadId: opts.threadId || undefined }),
  });
  return sent.id;
}
