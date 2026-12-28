import { connect, publicContent, readDocument } from "../lib/store.js";

export default async function site(request, response) {
  response.setHeader("Cache-Control", "no-store");
  if (request.method !== "GET") return response.status(405).end();
  try {
    await connect();
    const page = await readDocument();
    return response.status(200).json({ content: publicContent(page.content), revision: page.revision });
  } catch {
    return response.status(503).json({ error: "Content unavailable" });
  }
}
