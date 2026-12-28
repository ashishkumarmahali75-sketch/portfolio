import nodemailer from "nodemailer";

// Set both values in Vercel's Production environment, never in the public files.
const mailbox = (process.env.GMAIL_USER || "").trim();
const password = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
const configured = validEmail(mailbox) && password.length === 16;

const transport = configured ? nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  tls: { minVersion: "TLSv1.2" },
  auth: { user: mailbox, pass: password },
  connectionTimeout: 8000,
  greetingTimeout: 8000,
  socketTimeout: 12000,
  disableFileAccess: true,
  disableUrlAccess: true
}) : null;

function validEmail(value) {
  return value.length <= 150 && !value.includes("..") &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
}

// Validate again here. The browser cannot choose the sender, recipient or mail headers.
function parseMessage(data) {
  if (!data || typeof data !== "object" || data.website) return null;
  const { name, email, subject, message } = data;
  if (![name, email, subject, message].every(value => typeof value === "string")) return null;
  if ([name, email, subject].some(value => /[\u0000-\u001f\u007f]/.test(value))) return null;
  if (name.trim().length < 2 || name.length > 70 || !validEmail(email.trim())) return null;
  if (subject.trim().length < 3 || subject.length > 110) return null;
  if (message.trim().length < 10 || message.length > 900 || message.includes("\0")) return null;
  return { name: name.trim(), email: email.trim(), subject: subject.trim(), message: message.trim() };
}

// Best-effort per-instance throttling. A platform firewall can add a global limit.
const attempts = new Map();
const interval = 10 * 60 * 1000;
function allowSubmission(request) {
  const now = Date.now();
  const address = request.headers["x-vercel-forwarded-for"] ||
    request.headers["x-real-ip"] || request.socket?.remoteAddress || "unknown";
  const key = String(address).split(",")[0].trim();
  for (const [ip, entry] of attempts) {
    if (entry.expires <= now) attempts.delete(ip);
  }
  if (!attempts.has(key)) {
    if (attempts.size >= 2000) return false;
    attempts.set(key, { count: 0, expires: now + interval });
  }
  const entry = attempts.get(key);
  if (entry.count >= 3) return false;
  entry.count += 1;
  return true;
}

export default async function contact(request, response) {
  response.setHeader("Cache-Control", "no-store");
  // The client can offer a draft if delivery hasn't been configured yet.
  if (request.method === "GET") return response.status(200).json({ enabled: configured });
  if (request.method !== "POST") {
    response.setHeader("Allow", "GET, POST");
    return response.status(405).json({ ok: false });
  }

  const origin = request.headers.origin;
  if (origin && origin !== `https://${request.headers.host}`) {
    return response.status(403).json({ ok: false });
  }
  const contentType = request.headers["content-type"] || "";
  if (contentType.split(";")[0].trim().toLowerCase() !== "application/json") {
    return response.status(415).json({ ok: false });
  }
  if (Number(request.headers["content-length"]) > 12000) {
    return response.status(413).json({ ok: false });
  }

  let contact;
  try {
    const data = request.body;
    contact = parseMessage(typeof data === "string" ? JSON.parse(data) : data);
  } catch {
    return response.status(400).json({ ok: false });
  }
  if (!contact) return response.status(400).json({ ok: false });
  if (!transport) return response.status(503).json({ ok: false });
  if (!allowSubmission(request)) return response.status(429).json({ ok: false });

  try {
    const result = await transport.sendMail({
      from: { name: "ASHISH GAMERS", address: mailbox },
      to: mailbox,
      replyTo: { address: contact.email },
      subject: `[ASHISH GAMERS] ${contact.subject}`,
      text: [
        "New message from the ASHISH GAMERS contact form",
        `Name: ${contact.name}`,
        `Email: ${contact.email}`,
        `Subject: ${contact.subject}`,
        "",
        contact.message
      ].join("\n")
    });
    if (!result.accepted?.length) return response.status(502).json({ ok: false });
    return response.status(200).json({ ok: true });
  } catch {
    // Do not log form data, SMTP details or credentials to the browser or runtime logs.
    return response.status(502).json({ ok: false });
  }
}
