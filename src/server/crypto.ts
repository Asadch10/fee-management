/* CNIC numbers: AES-GCM for storage, a keyed HMAC for exact matching. Both derive from CNIC_KEY. */
const enc = new TextEncoder();
const b64 = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b as ArrayBuffer)));
const unb64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
async function derive(secret: string, purpose: string) {
  return crypto.subtle.digest("SHA-256", enc.encode(`${purpose}:${secret}`));
}
export async function sealCnic(secret: string, tenantId: string, cnic: string | null) {
  if (!cnic) return { cnicEnc: null, cnicHash: null, cnicLast: null };
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey("raw", await derive(secret, "enc"), "AES-GCM", false, ["encrypt"]);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: enc.encode(tenantId) }, key, enc.encode(cnic));
  return { cnicEnc: `${b64(iv)}.${b64(ct)}`, cnicHash: await hashCnic(secret, tenantId, cnic), cnicLast: cnic.slice(-4) };
}
export async function openCnic(secret: string, tenantId: string, sealed: string | null) {
  if (!sealed) return null;
  const [iv, ct] = sealed.split(".");
  const key = await crypto.subtle.importKey("raw", await derive(secret, "enc"), "AES-GCM", false, ["decrypt"]);
  const d = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: unb64(iv), additionalData: enc.encode(tenantId) }, key, unb64(ct)));
  return `${d.slice(0, 5)}-${d.slice(5, 12)}-${d.slice(12)}`;
}
export async function hashCnic(secret: string, tenantId: string, cnic: string) {
  const key = await crypto.subtle.importKey("raw", await derive(secret, "mac"), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64(await crypto.subtle.sign("HMAC", key, enc.encode(`${tenantId}:${cnic}`)));
}
export async function sha256(bytes: Uint8Array) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", bytes as BufferSource))].map((b) => b.toString(16).padStart(2, "0")).join("");
}
/* Passwords: PBKDF2 through WebCrypto. Better Auth's default scrypt runs in JavaScript and passes the CPU limit of a free Worker. */
const ITER = 100_000; // the most Workers allows
async function pbkdf2(password: string, salt: Uint8Array, iterations: number) {
  const k = await crypto.subtle.importKey("raw", enc.encode(password.normalize("NFKC")), "PBKDF2", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: salt as BufferSource, iterations }, k, 256));
}
export async function hashPassword(password: string) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  return `pbkdf2$${ITER}$${b64(salt)}$${b64(await pbkdf2(password, salt, ITER))}`;
}
export async function verifyPassword({ hash, password }: { hash: string; password: string }) {
  const [, iter, salt, want] = hash.split("$");
  const a = await pbkdf2(password, unb64(salt), Number(iter)), b = unb64(want);
  let diff = a.length ^ b.length;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}
