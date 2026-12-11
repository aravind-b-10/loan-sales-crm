import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE = "lcrm_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 12; // 12h — one working day

export type SessionClaims = { sub: string; role: "ADMIN" | "STAFF"; tv: number };

function secretKey() {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) throw new Error("AUTH_SECRET must be set to at least 32 characters");
  return new TextEncoder().encode(secret);
}

export async function signSession(claims: SessionClaims): Promise<string> {
  return new SignJWT({ role: claims.role, tv: claims.tv })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(claims.sub)
    .setIssuedAt()
    .setExpirationTime(`${SESSION_TTL_SECONDS}s`)
    .sign(secretKey());
}

export async function verifySession(token: string | undefined): Promise<SessionClaims | null> {
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secretKey(), { algorithms: ["HS256"] });
    if (typeof payload.sub !== "string") return null;
    const role = payload.role === "ADMIN" ? "ADMIN" : payload.role === "STAFF" ? "STAFF" : null;
    if (!role || typeof payload.tv !== "number") return null;
    return { sub: payload.sub, role, tv: payload.tv };
  } catch {
    return null;
  }
}
