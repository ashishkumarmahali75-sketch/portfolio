import { authorized, connect, db } from "../lib/store.js";

export default async function media(request, response) {
  response.setHeader("Cache-Control", "private, no-store");
  response.setHeader("X-Content-Type-Options", "nosniff");
  if (request.method !== "GET") return response.status(405).end();
  const { id } = request.query;
  if (typeof id !== "string" || !/^[a-f0-9-]{36}$/.test(id)) return response.status(404).end();
  try {
    await connect();
    const owner = await authorized(request);
    const [photo] = await db`SELECT encode(bytes,'base64') AS data FROM ag_photos
      WHERE id=${id} AND (${owner}::boolean OR EXISTS (
        SELECT 1 FROM ag_portfolio WHERE published_media ? ${id}
      ))`;
    if (!photo) return response.status(404).end();
    response.setHeader("Content-Type", "image/webp");
    if (!owner) response.setHeader("Cache-Control", "public, max-age=60, s-maxage=60");
    return response.status(200).end(Buffer.from(photo.data, "base64"));
  } catch {
    return response.status(503).end();
  }
}
