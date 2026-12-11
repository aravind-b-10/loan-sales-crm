import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

/** Signed URLs for documents live this long. */
export const SIGNED_URL_TTL_SECONDS = 60;

export interface StorageDriver {
  put(key: string, bytes: Uint8Array, contentType: string): Promise<void>;
  signedUrl(key: string, ttlSeconds: number): Promise<string>;
  remove(key: string): Promise<void>;
}

// ── Supabase (production) ─────────────────────────────────────
class SupabaseStorage implements StorageDriver {
  private client: SupabaseClient;
  private bucketReady = false;
  constructor(url: string, serviceKey: string, private bucket: string) {
    this.client = createClient(url, serviceKey, { auth: { persistSession: false, autoRefreshToken: false } });
  }
  async ensureBucket() {
    if (this.bucketReady) return;
    const { data } = await this.client.storage.getBucket(this.bucket);
    if (!data) {
      const { error } = await this.client.storage.createBucket(this.bucket, {
        public: false,
        fileSizeLimit: 4 * 1024 * 1024,
        allowedMimeTypes: ["application/pdf", "image/jpeg", "image/png"],
      });
      if (error && !/already exists/i.test(error.message)) throw new Error(`Storage bucket error: ${error.message}`);
    }
    this.bucketReady = true;
  }
  async put(key: string, bytes: Uint8Array, contentType: string) {
    await this.ensureBucket();
    const { error } = await this.client.storage.from(this.bucket).upload(key, bytes, { contentType, upsert: true });
    if (error) throw new Error(`Upload failed: ${error.message}`);
  }
  async signedUrl(key: string, ttlSeconds: number) {
    const { data, error } = await this.client.storage.from(this.bucket).createSignedUrl(key, ttlSeconds);
    if (error || !data) throw new Error(`Could not sign file URL: ${error?.message ?? "unknown error"}`);
    return data.signedUrl;
  }
  async remove(key: string) {
    await this.client.storage.from(this.bucket).remove([key]);
  }
}

// ── Local disk (development only) ─────────────────────────────
const LOCAL_ROOT = path.join(process.cwd(), ".uploads");

function sign(key: string, exp: number) {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`${key}:${exp}`).digest("base64url");
}

export function verifyLocalSignature(key: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Math.floor(Date.now() / 1000)) return false;
  const expected = Buffer.from(sign(key, exp));
  const given = Buffer.from(sig);
  return expected.length === given.length && timingSafeEqual(expected, given);
}

export function localPath(key: string) {
  const resolved = path.resolve(LOCAL_ROOT, key);
  if (!resolved.startsWith(LOCAL_ROOT)) throw new Error("Invalid key");
  return resolved;
}

class LocalStorage implements StorageDriver {
  async put(key: string, bytes: Uint8Array) {
    const file = localPath(key);
    await mkdir(path.dirname(file), { recursive: true });
    await writeFile(file, bytes);
  }
  async signedUrl(key: string, ttlSeconds: number) {
    const exp = Math.floor(Date.now() / 1000) + ttlSeconds;
    return `/api/files/local?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sign(key, exp)}`;
  }
  async remove(key: string) {
    await unlink(localPath(key)).catch(() => undefined);
  }
}

export async function readLocalFile(key: string) {
  return readFile(localPath(key));
}

let driver: StorageDriver | null = null;

export function storage(): StorageDriver {
  if (driver) return driver;
  const mode = process.env.STORAGE_DRIVER ?? (process.env.SUPABASE_URL ? "supabase" : "local");
  if (mode === "supabase") {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !key) throw new Error("SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required for Supabase storage");
    driver = new SupabaseStorage(url, key, process.env.SUPABASE_BUCKET ?? "loan-documents");
  } else {
    driver = new LocalStorage();
  }
  return driver;
}

export function isLocalStorage() {
  return (process.env.STORAGE_DRIVER ?? (process.env.SUPABASE_URL ? "supabase" : "local")) === "local";
}
