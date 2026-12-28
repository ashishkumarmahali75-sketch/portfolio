import nodemailer from "nodemailer";

// Set both values in Vercel's Production environment, never in the public files.
export const mailbox = (process.env.GMAIL_USER || "").trim();
const password = (process.env.GMAIL_APP_PASSWORD || "").replace(/\s/g, "");
export const configured = validEmail(mailbox) && password.length === 16;

export const transport = configured ? nodemailer.createTransport({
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

export function validEmail(value) {
  return value.length <= 150 && !value.includes("..") &&
    /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(value);
}
