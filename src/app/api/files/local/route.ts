import path from "node:path";
import { isLocalStorage, readLocalFile, verifyLocalSignature } from "@/server/storage";

const CONTENT_TYPES: Record<string, string> = { ".pdf": "application/pdf", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png" };

/** Serves files for the local (development) storage driver behind an HMAC-signed, expiring URL. */
export async function GET(req: Request) {
  if (!isLocalStorage()) return new Response("Not found", { status: 404 });
  const sp = new URL(req.url).searchParams;
  const key = sp.get("key") ?? "";
  const exp = Number(sp.get("exp"));
  const sig = sp.get("sig") ?? "";
  if (!key || !sig || !verifyLocalSignature(key, exp, sig)) {
    return new Response("This link is invalid or has expired.", { status: 403, headers: { "Cache-Control": "no-store" } });
  }
  let bytes: Buffer;
  try {
    bytes = await readLocalFile(key);
  } catch {
    return new Response("File not found", { status: 404 });
  }
  const ext = path.extname(key).toLowerCase();
  const name = path.basename(key).replace(/"/g, "");
  return new Response(new Uint8Array(bytes), {
    headers: {
      "Content-Type": CONTENT_TYPES[ext] ?? "application/octet-stream",
      "Content-Length": String(bytes.byteLength),
      "Content-Disposition": `inline; filename="${name}"`,
      "Cache-Control": "private, max-age=60",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
