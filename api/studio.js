import { randomInt, randomUUID } from "node:crypto";
import { mailbox, transport } from "../lib/mailer.js";
import { schema, icons, stockImages, validateContent } from "../lib/content.js";
import {
  authorized, connect, cookie, db, hash, library, newToken, publish,
  readDocument, setCookie
} from "../lib/store.js";

const origin = "https://ashish-gamers-admin.vercel.app";
const error = (response, status, message) => response.status(status).json({ error: message });
const ok = (response, value = {}) => response.status(200).json({ ok: true, ...value });

async function workspace(response) {
  const [page, photos] = await Promise.all([readDocument(), library()]);
  return ok(response, { authenticated: true, ...page, photos, schema, icons, stockImages });
}

async function sendCode(body, response) {
  if (!transport) return error(response, 503, "The owner's email is not set up yet.");
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email || email.length > 180) return error(response, 400, "Enter the owner’s Gmail address.");

  const challenge = newToken();
  const code = String(randomInt(100000, 1000000));
  if (email === mailbox.toLowerCase()) {
    // Limit sends across all server instances. No address supplied by the client
    // is ever used as a recipient, and neither codes nor cookies are logged.
    const [, , , rows] = await db.transaction([
      db`SELECT pg_advisory_xact_lock(8274203)`,
      db`DELETE FROM ag_codes WHERE created_at < now() - interval '1 hour'`,
      db`DELETE FROM ag_sessions WHERE expires_at <= now()`,
      db`INSERT INTO ag_codes (challenge, digest)
         SELECT ${hash(challenge)}, ${hash(challenge + ":" + code)}
         WHERE NOT EXISTS (SELECT 1 FROM ag_codes WHERE created_at > now() - interval '60 seconds')
           AND (SELECT count(*) FROM ag_codes) < 10 RETURNING challenge`
    ]);
    if (rows.length) {
      try {
        const result = await transport.sendMail({
          from: { name: "Ashish Studio", address: mailbox },
          to: mailbox,
          subject: "Your Ashish Studio sign-in code",
          text: `Your sign-in code is ${code}.\n\nEnter it only at ${origin}. It expires in 10 minutes. Never share this code, including in chat. If you didn't ask to sign in, ignore this email.`
        });
        if (!result.accepted?.length) throw new Error("Email not accepted");
      } catch {
        return error(response, 503, "Could not email the code. Check the Gmail app password in Vercel and try again in one minute.");
      }
    } else {
      // Preserve any still-valid code rather than invalidating it by resending.
      return ok(response, { wait: true });
    }
  }
  setCookie(response, challenge, 600);
  return ok(response);
}

async function verifyCode(request, response, body) {
  const challenge = cookie(request);
  if (!challenge || typeof body.code !== "string" || !/^\d{6}$/.test(body.code)) {
    return error(response, 400, "Enter the six-digit code in this browser.");
  }
  // A single conditional update consumes the code and counts failed entries.
  const [row] = await db`UPDATE ag_codes SET attempts=attempts+1,
      used=(digest=${hash(challenge + ":" + body.code)})
    WHERE challenge=${hash(challenge)} AND used=false AND attempts<5
      AND created_at > now() - interval '10 minutes'
    RETURNING used`;
  if (!row?.used) return error(response, 400, "Incorrect or expired code. Please check your inbox or request another code.");
  const session = newToken();
  await db`INSERT INTO ag_sessions (digest, expires_at) VALUES (${hash(session)}, now() + interval '12 hours')`;
  setCookie(response, session, 43200);
  return workspace(response);
}

async function saveImage(body, response) {
  // Browser uploads are re-encoded as WebP. Do not accept arbitrary files or URLs.
  const data = body.data;
  if (typeof data !== "string" || data.length > 2600000) return error(response, 413, "Choose a smaller image.");
  const bytes = Buffer.from(data, "base64");
  if (bytes.length < 30 || bytes.toString("ascii", 0, 4) !== "RIFF" ||
      bytes.toString("ascii", 8, 12) !== "WEBP" || bytes.readUInt32LE(4) + 8 !== bytes.length ||
      !["VP8 ", "VP8L", "VP8X"].includes(bytes.toString("ascii", 12, 16))) {
    return error(response, 400, "Please choose a supported photo.");
  }
  const name = String(body.name || "Photo").replace(/[\u0000-\u001f]/g, "").slice(0, 110);
  const id = randomUUID();
  const [, rows] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(8274202)`,
    db`INSERT INTO ag_photos (id, name, bytes)
       SELECT ${id}, ${name}, decode(${bytes.toString("base64")}, 'base64')
       WHERE (SELECT coalesce(sum(octet_length(bytes)),0) FROM ag_photos) + ${bytes.length} <= 157286400
         AND (SELECT count(*) FROM ag_photos) < 300
       RETURNING id, name, octet_length(bytes) AS size, created_at AS "createdAt"`
  ]);
  if (!rows.length) return error(response, 409, "The photo library is full. Remove unused photos first.");
  return ok(response, { photo: rows[0] });
}

async function deleteImage(id, response) {
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return error(response, 400, "Select an uploaded photo.");
  // Cross-check the whole saved document, including currently hidden sections.
  const reference = `/api/media?id=${id}`;
  const [, rows] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(8274202)`,
    db`DELETE FROM ag_photos WHERE id=${id} AND NOT EXISTS (
         SELECT 1 FROM ag_portfolio WHERE position(${reference} in content::text)>0
       ) RETURNING id`
  ]);
  if (!rows.length) return error(response, 409, "Remove the photo from all sections and publish those changes first.");
  return ok(response);
}

export default async function studio(request, response) {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (!["GET", "POST"].includes(request.method)) return error(response, 405, "Unsupported operation.");
  const headers = request.headers;
  if (request.method === "POST" && (headers.origin !== origin || headers["x-ashish-studio"] !== "1" ||
      headers["content-type"]?.split(";")[0] !== "application/json")) {
    return error(response, 403, "Use the official Ashish Studio website.");
  }
  try {
    await connect();
    if (request.method === "GET") {
      if (!await authorized(request)) return ok(response, { authenticated: false, ready: Boolean(transport) });
      return await workspace(response);
    }
    const body = request.body || {};
    if (body.action === "request") return await sendCode(body, response);
    if (body.action === "verify") return await verifyCode(request, response, body);
    if (body.action === "logout") {
      if (cookie(request)) await db`DELETE FROM ag_sessions WHERE digest=${hash(cookie(request))}`;
      setCookie(response, "", 0);
      return ok(response);
    }
    if (!await authorized(request)) return error(response, 401, "Sign in again to continue.");
    if (body.action === "upload") return await saveImage(body, response);
    if (body.action === "removePhoto") return await deleteImage(body.id, response);
    if (body.action === "publish") {
      if (!Number.isSafeInteger(body.revision)) return error(response, 400, "Refresh the editor first.");
      let validated;
      try {
        validated = validateContent(body.content);
      } catch (issue) {
        return error(response, 400, issue.message);
      }
      const row = await publish(validated.content, validated.mediaIds, body.revision);
      if (!row) return error(response, 409, "The site or photos changed in another tab. Refresh before publishing.");
      return ok(response, { content: validated.content, ...row });
    }
    return error(response, 400, "Unknown editor action.");
  } catch {
    return error(response, 503, "Studio is temporarily unavailable. Please try again shortly.");
  }
}
