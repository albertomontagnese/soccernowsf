import { checkLogin, clearSessionCookie, createSessionCookie, getRequestRole } from "../../helpers/adminAuth";

// GET: current role. POST {username, password}: log in. DELETE: log out.
export default function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET") {
    const role = getRequestRole(req);
    return res.status(200).json({ role: role === "owner" || role === "guest" ? role : null });
  }
  if (req.method === "POST") {
    const { username, password } = req.body || {};
    const account = checkLogin(username, password);
    if (!account || !process.env.ADMIN_SESSION_SECRET) {
      return res.status(401).json({ message: "Wrong username or password" });
    }
    res.setHeader("Set-Cookie", createSessionCookie(account.role, account.username));
    return res.status(200).json({ role: account.role });
  }
  if (req.method === "DELETE") {
    res.setHeader("Set-Cookie", clearSessionCookie());
    return res.status(200).json({ role: null });
  }
  res.setHeader("Allow", "GET, POST, DELETE");
  return res.status(405).json({ message: "Method not allowed" });
}
