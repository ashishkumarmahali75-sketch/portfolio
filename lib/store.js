import { neon } from "@neondatabase/serverless";
import { createHash, randomBytes } from "node:crypto";
import { initial } from "./content.js";

let initialized;
const connection = process.env.DATABASE_URL;
export const db = connection ? neon(connection) : null;

// Transactions and an advisory lock make concurrent cold starts safe. Only an
// empty database is seeded; publishing a deployment does not reset the site.
async function bootstrap() {
  await db.transaction([
    db`SELECT pg_advisory_xact_lock(8274201)`,
    db`CREATE TABLE IF NOT EXISTS ag_portfolio (
      id integer PRIMARY KEY CHECK (id = 1),
      content jsonb NOT NULL,
      published_media jsonb NOT NULL DEFAULT '[]',
      revision integer NOT NULL DEFAULT 1,
      updated_at timestamptz NOT NULL DEFAULT now()
    )`,
    db`CREATE TABLE IF NOT EXISTS ag_photos (
      id text PRIMARY KEY,
      name text NOT NULL,
      bytes bytea NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    db`CREATE TABLE IF NOT EXISTS ag_codes (
      challenge text PRIMARY KEY,
      digest text NOT NULL,
      attempts integer NOT NULL DEFAULT 0,
      used boolean NOT NULL DEFAULT false,
      created_at timestamptz NOT NULL DEFAULT now()
    )`,
    db`CREATE TABLE IF NOT EXISTS ag_sessions (
      digest text PRIMARY KEY,
      expires_at timestamptz NOT NULL
    )`,
    db`INSERT INTO ag_portfolio (id, content) VALUES (1, ${JSON.stringify(initial)}::jsonb)
       ON CONFLICT (id) DO NOTHING`
  ]);
}

export async function connect() {
  if (!db) throw new Error("Database not connected");
  if (!initialized) initialized = bootstrap().catch(error => {
    initialized = null;
    throw error;
  });
  await initialized;
}

export function hash(value) {
  return createHash("sha256").update(value).digest("hex");
}

export function newToken() {
  return randomBytes(32).toString("hex");
}

export function cookie(request) {
  return request.headers.cookie?.match(/(?:^|;\s*)__Host-ag-studio=([a-f0-9]{64})(?:;|$)/)?.[1] || "";
}

export function setCookie(response, token, seconds) {
  response.setHeader("Set-Cookie", `__Host-ag-studio=${token}; Path=/; Max-Age=${seconds}; Secure; HttpOnly; SameSite=Strict`);
}

export async function authorized(request) {
  const token = cookie(request);
  if (!token) return false;
  const rows = await db`SELECT 1 FROM ag_sessions WHERE digest=${hash(token)} AND expires_at > now()`;
  return rows.length === 1;
}

export async function readDocument() {
  const [row] = await db`SELECT content, revision, updated_at AS "updatedAt" FROM ag_portfolio WHERE id = 1`;
  return row;
}

export function publicContent(content) {
  const result = { ...content };
  for (const [settings, collection] of [["gameSettings", "games"], ["serviceSettings", "services"], ["gallerySettings", "gallery"]]) {
    if (content[settings].enabled) continue;
    result[settings] = { ...initial[settings], enabled: false };
    result[collection] = [];
  }
  if (!content.about.enabled) result.about = { ...initial.about, enabled: false };
  if (!content.contact.enabled) result.contact = { ...initial.contact, enabled: false, showSocials: false };
  return result;
}

// Uploads are private until they are referenced by a visible published section.
export function publicImages(content) {
  const shown = publicContent(content);
  const paths = [shown.brand.logo, shown.hero.image, shown.hero.mobileImage,
    shown.about.image, ...shown.games.map(game => game.image),
    ...shown.gallery.map(shot => shot.image), ...shown.extras.map(block => block.image)];
  return [...new Set(paths.filter(path => path.startsWith("/api/media?id=")).map(path => path.split("=")[1]))];
}

export async function publish(content, mediaIds, revision) {
  const published = JSON.stringify(publicImages(content));
  const [, rows] = await db.transaction([
    db`SELECT pg_advisory_xact_lock(8274202)`,
    db`UPDATE ag_portfolio SET
         content=${JSON.stringify(content)}::jsonb,
         published_media=${published}::jsonb,
         revision=revision + 1, updated_at=now()
       WHERE id = 1 AND revision=${revision}
         AND NOT EXISTS (
           SELECT 1 FROM jsonb_array_elements_text(${JSON.stringify(mediaIds)}::jsonb) AS refs(key)
           WHERE NOT EXISTS (SELECT 1 FROM ag_photos p WHERE p.id=refs.key)
         )
       RETURNING revision, updated_at AS "updatedAt"`
  ]);
  return rows[0];
}

export async function library() {
  return db`SELECT id, name, octet_length(bytes) AS size, created_at AS "createdAt"
            FROM ag_photos ORDER BY created_at DESC`;
}
