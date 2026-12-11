import { config } from "./config";

const UNDELIVERABLE = [/@(.+\.)?example\.(com|org|net)$/i, /\.(example|test|invalid|localhost)$/i];

/** Sample inbox addresses are fake, so replies to them are logged but never delivered. */
export function isSampleAddress(email: string) {
  return UNDELIVERABLE.some((re) => re.test(email.trim()));
}

export async function sendWithResend(opts: { to: string; subject: string; text: string }) {
  const res = await fetch(`${config.resend.baseUrl}/emails`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.resend.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from: config.resend.from, to: [opts.to], subject: opts.subject, text: opts.text }),
    cache: "no-store",
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.message || `Email service refused the message (${res.status})`);
  return data?.id as string | undefined;
}
