import crypto from "crypto";

// ─────────────────────────────────────────────────────────────
// Segredo usado para assinar tokens de sessão e de recuperação.
// Em produção defina AUTH_SECRET na Vercel. Sem ele, o segredo é
// derivado da DATABASE_URL (estável entre instâncias serverless).
// ─────────────────────────────────────────────────────────────
const SECRET = (() => {
  if (process.env.AUTH_SECRET) return process.env.AUTH_SECRET;
  if (process.env.DATABASE_URL) {
    return crypto.createHash("sha256").update("pulso-auth:" + process.env.DATABASE_URL).digest("hex");
  }
  console.warn("[Pulso Auth] AUTH_SECRET não definido — usando segredo temporário (sessões caem ao reiniciar).");
  return crypto.randomBytes(32).toString("hex");
})();

// ─────────────── SENHAS (scrypt + salt) ───────────────
const SCRYPT_PREFIX = "scrypt$";

export function isHashed(stored: string): boolean {
  return typeof stored === "string" && stored.startsWith(SCRYPT_PREFIX);
}

export function hashPassword(password: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16);
    crypto.scrypt(password, salt, 64, (err, key) => {
      if (err) return reject(err);
      resolve(`${SCRYPT_PREFIX}${salt.toString("base64")}$${key.toString("base64")}`);
    });
  });
}

function safeEqual(a: Buffer, b: Buffer): boolean {
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Confere a senha. Aceita senhas antigas em texto puro (legacy=true) para migrar no login. */
export function verifyPassword(password: string, stored: string): Promise<{ ok: boolean; legacy: boolean }> {
  return new Promise((resolve) => {
    if (!stored) return resolve({ ok: false, legacy: false });
    if (!isHashed(stored)) {
      return resolve({ ok: safeEqual(Buffer.from(password), Buffer.from(stored)), legacy: true });
    }
    const [, saltB64, keyB64] = stored.split("$");
    const expected = Buffer.from(keyB64 || "", "base64");
    crypto.scrypt(password, Buffer.from(saltB64 || "", "base64"), expected.length || 64, (err, key) => {
      if (err) return resolve({ ok: false, legacy: false });
      resolve({ ok: safeEqual(key, expected), legacy: false });
    });
  });
}

// ─────────────── REGRAS DE SENHA (iguais às do app) ───────────────
export function validatePasswordStrength(password: string, birthDateInput?: unknown): string | null {
  const birthDate =
    birthDateInput instanceof Date
      ? birthDateInput.toISOString().slice(0, 10)
      : typeof birthDateInput === "string"
        ? birthDateInput
        : "";
  if (!password || password.length < 6) return "A senha deve ter pelo menos 6 caracteres.";
  if (password.length > 128) return "A senha é longa demais.";
  if ((password.match(/\d/g) || []).length < 2) return "A senha deve conter pelo menos 2 números.";
  if (!/[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?~`]/.test(password)) {
    return "A senha deve conter pelo menos 1 caractere especial (!@#$...).";
  }
  if (birthDate) {
    const clean = birthDate.replace(/\D/g, "");
    const lower = password.toLowerCase();
    if (clean.length >= 4) {
      const year = clean.substring(0, 4);
      const monthDay = clean.length >= 8 ? clean.substring(4, 8) : "";
      const dayMonth = clean.length >= 8 ? clean.substring(6, 8) + clean.substring(4, 6) : "";
      if (
        lower.includes(year) ||
        lower.includes(clean) ||
        (monthDay && lower.includes(monthDay)) ||
        (dayMonth && lower.includes(dayMonth)) ||
        lower.includes(birthDate.toLowerCase())
      ) {
        return "A senha não pode conter sua data de nascimento ou ano!";
      }
    }
  }
  return null;
}

// ─────────────── TOKENS ASSINADOS (HMAC-SHA256) ───────────────
type TokenKind = "session" | "reset" | "unsub";
interface TokenPayload {
  e: string; // e-mail
  v: number; // versão de sessão do usuário (muda quando a senha é trocada)
  k: TokenKind;
  r?: number; // id do pedido de recuperação
  exp: number; // expiração (ms)
}

const b64url = (b: Buffer | string) => Buffer.from(b).toString("base64url");
const sign = (data: string) => crypto.createHmac("sha256", SECRET).update(data).digest("base64url");

export const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000; // 30 dias
export const RESET_TTL_MS = 15 * 60 * 1000; // 15 minutos

export function createToken(payload: Omit<TokenPayload, "exp">, ttlMs: number): string {
  const body = b64url(JSON.stringify({ ...payload, exp: Date.now() + ttlMs }));
  return `${body}.${sign(body)}`;
}

export function readToken(token: string | undefined, kind: TokenKind): TokenPayload | null {
  if (!token || typeof token !== "string") return null;
  const [body, sig] = token.split(".");
  if (!body || !sig) return null;
  if (!safeEqual(Buffer.from(sig), Buffer.from(sign(body)))) return null;
  try {
    const p = JSON.parse(Buffer.from(body, "base64url").toString("utf-8")) as TokenPayload;
    if (p.k !== kind || typeof p.exp !== "number" || p.exp < Date.now()) return null;
    return p;
  } catch {
    return null;
  }
}

// ─────────────── CÓDIGO DE RECUPERAÇÃO ───────────────
export function generateResetCode(): string {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, "0");
}

export function hashResetCode(email: string, code: string): string {
  return crypto.createHmac("sha256", SECRET).update(`${email.toLowerCase().trim()}:${code}`).digest("hex");
}

export function resetCodeMatches(email: string, code: string, storedHash: string): boolean {
  return safeEqual(Buffer.from(hashResetCode(email, code)), Buffer.from(storedHash || ""));
}

export function isValidEmail(email: unknown): email is string {
  return typeof email === "string" && email.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}
