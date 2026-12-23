export function readInvoiceEmail(value: unknown) {
  if (typeof value !== "string") return "";
  const email = value.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) return "";
  return email;
}

export const emailLogoContentId = "brand-logo";

export type EmailLogoAttachment = {
  filename: string;
  content: string;
  content_id: string;
  content_type: string;
};

const logoDataUrlPattern = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/]+=*)$/;

/** Turns the stored email logo data URL into an inline (CID) attachment, or null when there is none. */
export function emailLogoAttachment(dataUrl: string | null | undefined): EmailLogoAttachment | null {
  const match = dataUrl ? logoDataUrlPattern.exec(dataUrl) : null;
  if (!match || !match[1] || !match[2]) return null;
  const extension = match[1] === "image/jpeg" ? "jpg" : match[1].slice("image/".length);
  return {
    filename: `logo.${extension}`,
    content: match[2],
    content_id: emailLogoContentId,
    content_type: match[1],
  };
}

export async function sendInvoiceEmail(input: {
  to: string;
  subject: string;
  html: string;
  senderName?: string;
  logo?: EmailLogoAttachment | null;
}) {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.INVOICE_FROM_EMAIL?.trim();
  if (!apiKey || !from) {
    return { sent: false as const, message: "Invoice email is not configured." };
  }
  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      from: formatSender(from, input.senderName),
      to: [input.to],
      subject: input.subject,
      html: input.html,
      ...(input.logo ? { attachments: [input.logo] } : {}),
    }),
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) {
    return { sent: false as const, message: "The invoice email could not be sent." };
  }
  return { sent: true as const, message: "Invoice sent." };
}

/** Applies the configured sender name unless the address already carries a display name. */
export function formatSender(from: string, senderName?: string) {
  const name = senderName?.trim() ?? "";
  if (!name || from.includes("<") || /[<>\r\n"]/.test(name)) return from;
  return `${name} <${from}>`;
}
