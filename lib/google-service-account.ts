import { createSign } from "node:crypto";

export type GoogleServiceAccountCredentials = {
  clientEmail: string;
  privateKey: string;
};

function normalizeWhitespace(value: string): string {
  return String(value ?? "").trim();
}

function normalizePrivateKey(value: string): string {
  return value.replace(/^["']|["']$/g, "").replace(/\\n/g, "\n").trim();
}

function normalizeEmail(value: string): string {
  return normalizeWhitespace(value).toLowerCase();
}

function toBase64UrlJson(obj: Record<string, unknown>): string {
  return Buffer.from(JSON.stringify(obj), "utf8")
    .toString("base64")
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/g, "");
}

export function parseServiceAccountJson(jsonRaw: string): GoogleServiceAccountCredentials | null {
  const raw = normalizeWhitespace(jsonRaw);
  if (!raw) return null;
  const candidates = Array.from(new Set([raw, raw.replace(/^["']|["']$/g, "")])).filter(Boolean);
  for (const candidate of candidates) {
    try {
      const parsedRaw = JSON.parse(candidate) as unknown;
      const parsed =
        typeof parsedRaw === "string"
          ? (JSON.parse(parsedRaw) as { client_email?: unknown; private_key?: unknown })
          : (parsedRaw as { client_email?: unknown; private_key?: unknown });
      const clientEmail = normalizeEmail(String(parsed.client_email || ""));
      const privateKey = normalizePrivateKey(String(parsed.private_key || ""));
      if (clientEmail && privateKey) {
        return { clientEmail, privateKey };
      }
    } catch {
      // try next
    }
  }
  return null;
}

type CachedToken = { token: string; expiresAtMs: number };
const tokenCache = new Map<string, CachedToken>();
const tokenInFlight = new Map<string, Promise<string | null>>();

/**
 * OAuth2 access token for a Google service account (optional Workspace user subject for DWD).
 */
export async function fetchGoogleAccessToken(params: {
  credentials: GoogleServiceAccountCredentials;
  scopes: string[];
  subject?: string;
}): Promise<string | null> {
  const scopeKey = [...new Set(params.scopes.map((s) => normalizeWhitespace(s)).filter(Boolean))]
    .sort()
    .join(" ");
  if (!scopeKey) return null;

  const subject = normalizeEmail(params.subject || "");
  const cacheKey = `${params.credentials.clientEmail}|${subject || "-"}|${scopeKey}`;

  const cached = tokenCache.get(cacheKey);
  if (cached && cached.expiresAtMs > Date.now() + 30_000) {
    return cached.token;
  }

  const existing = tokenInFlight.get(cacheKey);
  if (existing) return existing;

  const pending = (async (): Promise<string | null> => {
    const issuedAt = Math.floor(Date.now() / 1000);
    const exp = issuedAt + 3500;
    const header = toBase64UrlJson({ alg: "RS256", typ: "JWT" });
    const claims: Record<string, unknown> = {
      iss: params.credentials.clientEmail,
      scope: scopeKey,
      aud: "https://oauth2.googleapis.com/token",
      iat: issuedAt,
      exp,
    };
    if (subject) claims.sub = subject;
    const claimSet = toBase64UrlJson(claims);
    const unsignedJwt = `${header}.${claimSet}`;
    const signer = createSign("RSA-SHA256");
    signer.update(unsignedJwt);
    signer.end();
    const signature = signer
      .sign(params.credentials.privateKey, "base64")
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
    const assertion = `${unsignedJwt}.${signature}`;

    const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({
        grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
        assertion,
      }),
      cache: "no-store",
    });
    if (!tokenResponse.ok) {
      const errBody = await tokenResponse.text().catch(() => "");
      console.warn(
        `[google-sa] token request failed: ${tokenResponse.status}`,
        `scopes=${scopeKey.slice(0, 120)}`,
        `sub=${subject || "(none)"}`,
        errBody.slice(0, 300),
      );
      return null;
    }

    const payload = (await tokenResponse.json().catch(() => ({}))) as {
      access_token?: unknown;
      expires_in?: unknown;
    };
    const token = normalizeWhitespace(String(payload.access_token || ""));
    if (!token) return null;
    const expiresInSec = Number.parseInt(String(payload.expires_in || "3600"), 10);
    const ttlMs =
      (Number.isFinite(expiresInSec) ? Math.max(300, expiresInSec) : 3600) * 1000;
    tokenCache.set(cacheKey, { token, expiresAtMs: Date.now() + ttlMs });
    return token;
  })();

  tokenInFlight.set(cacheKey, pending);
  try {
    return await pending;
  } finally {
    tokenInFlight.delete(cacheKey);
  }
}

export function looksLikeEmailAddress(value: string): boolean {
  return /^[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}$/i.test(normalizeWhitespace(value));
}
