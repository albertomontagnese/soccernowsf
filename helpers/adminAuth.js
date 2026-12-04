// Server-side admin auth for the SoccerNow site.
//
// Logins live in Vercel env vars (never in the browser bundle):
//   ADMIN_OWNER_USER / ADMIN_OWNER_PASS   -> role "owner" (everything)
//   ADMIN_GUEST_USER / ADMIN_GUEST_PASS   -> role "guest" (roster page only)
//   ADMIN_SESSION_SECRET                  -> signs the session cookie
//   SOCCERNOW_API_KEY                     -> machine callers (WhatsApp bot)
//                                            send it as the x-soccernow-key header
// A login sets an HttpOnly cookie holding the role, signed with HMAC.
import crypto from "crypto";

export const SESSION_COOKIE = "sn_admin";
const SESSION_DAYS = 60;

function safeEqual(a, b) {
  const ab = Buffer.from(String(a ?? ""));
  const bb = Buffer.from(String(b ?? ""));
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

function accounts() {
  const list = [];
  const { ADMIN_OWNER_USER, ADMIN_OWNER_PASS, ADMIN_GUEST_USER, ADMIN_GUEST_PASS } = process.env;
  if (ADMIN_OWNER_USER && ADMIN_OWNER_PASS) list.push({ username: ADMIN_OWNER_USER, password: ADMIN_OWNER_PASS, role: "owner" });
  if (ADMIN_GUEST_USER && ADMIN_GUEST_PASS) list.push({ username: ADMIN_GUEST_USER, password: ADMIN_GUEST_PASS, role: "guest" });
  return list;
}

// Username is not case-sensitive; password is.
export function checkLogin(username, password) {
  const name = String(username || "").trim().toLowerCase();
  let match = null;
  for (const a of accounts()) {
    const ok = a.username.toLowerCase() === name && safeEqual(a.password, password);
    if (ok && !match) match = a;
  }
  return match ? { role: match.role, username: match.username } : null;
}

function secret() {
  return process.env.ADMIN_SESSION_SECRET || "";
}

function sign(data) {
  return crypto.createHmac("sha256", secret()).update(data).digest("base64url");
}

export function createSessionCookie(role, username) {
  const exp = Date.now() + SESSION_DAYS * 24 * 60 * 60 * 1000;
  const data = Buffer.from(JSON.stringify({ r: role, u: username, exp })).toString("base64url");
  const value = `${data}.${sign(data)}`;
  return `${SESSION_COOKIE}=${value}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${SESSION_DAYS * 24 * 60 * 60}`;
}

export function clearSessionCookie() {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=0`;
}

function readCookie(req, name) {
  const header = req.headers?.cookie || "";
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    if (part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

// 'owner' | 'guest' | 'service' | null
export function getRequestRole(req) {
  const key = process.env.SOCCERNOW_API_KEY;
  const sent = req.headers?.["x-soccernow-key"];
  if (key && sent && safeEqual(sent, key)) return "service";

  if (!secret()) return null;
  const raw = readCookie(req, SESSION_COOKIE);
  if (!raw) return null;
  const [data, sig] = raw.split(".");
  if (!data || !sig || !safeEqual(sig, sign(data))) return null;
  try {
    const payload = JSON.parse(Buffer.from(data, "base64url").toString("utf8"));
    if (!payload || typeof payload.exp !== "number" || payload.exp < Date.now()) return null;
    return payload.r === "owner" || payload.r === "guest" ? payload.r : null;
  } catch {
    return null;
  }
}

// Owner and the bot may see private player ratings.
export function canSeeRatings(role) {
  return role === "owner" || role === "service";
}

// Returns the role, or sends 401/403 and returns null.
export function requireRole(req, res, allowed = ["owner", "guest", "service"]) {
  const role = getRequestRole(req);
  if (!role) {
    res.status(401).json({ message: "Login required" });
    return null;
  }
  if (!allowed.includes(role)) {
    res.status(403).json({ message: "Not allowed" });
    return null;
  }
  return role;
}

// Removes private fields from a player/roster object for public responses.
export function stripPrivate(obj) {
  if (!obj || typeof obj !== "object") return obj;
  // eslint-disable-next-line no-unused-vars
  const { rating, guestRating, phoneNumber, ...rest } = obj;
  return rest;
}
