import React, { useEffect, useState } from "react";
import { Box, Button, Paper, TextField, Typography } from "@mui/material";

// Admin login. The check happens on the server (/api/adminSession, logins in
// Vercel env vars) and the session is an HttpOnly cookie, so no password is
// in the browser bundle.
//   owner: Alberto. Sees everything (/soccernowEdit and /playerConfig).
//   guest: helpers Alberto gives the roster login to. Only /soccernowEdit,
//          and the admin nav never shows /playerConfig to them.
export const ROLE_EVENT = "soccernow-admin-role";

let cachedRole = null;

function setCachedRole(role) {
  cachedRole = role === "owner" || role === "guest" ? role : null;
  if (typeof window !== "undefined") window.dispatchEvent(new Event(ROLE_EVENT));
}

// 'owner' | 'guest' | null, as last confirmed by the server.
export function getAdminRole() {
  return cachedRole;
}

let pending = null;
export function fetchAdminRole() {
  if (!pending) {
    pending = fetch("/api/adminSession", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { role: null }))
      .catch(() => ({ role: null }))
      .then((d) => {
        setCachedRole(d.role);
        return cachedRole;
      })
      .finally(() => {
        pending = null;
      });
  }
  return pending;
}

export async function logoutAdmin() {
  try {
    await fetch("/api/adminSession", { method: "DELETE" });
  } catch {
    // ignore
  }
  setCachedRole(null);
}

// Browsers from the old client-side login kept a flag in localStorage. It no
// longer grants anything, so clear it.
function clearLegacyFlags() {
  try {
    localStorage.removeItem("isAuthenticated");
    localStorage.removeItem("adminRole");
  } catch {
    // ignore
  }
}

export default function LoginGate({ title = "Admin login", allow = ["owner", "guest"], children }) {
  const [ready, setReady] = useState(false);
  const [role, setRole] = useState(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  const [busy, setBusy] = useState(false);

  useEffect(() => {
    clearLegacyFlags();
    let alive = true;
    fetchAdminRole().then((r) => {
      if (!alive) return;
      setRole(r);
      setReady(true);
    });
    const sync = () => setRole(getAdminRole());
    window.addEventListener(ROLE_EVENT, sync);
    return () => {
      alive = false;
      window.removeEventListener(ROLE_EVENT, sync);
    };
  }, []);

  const handleLogin = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/adminSession", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !allow.includes(data.role)) {
        // A guest login on an owner-only page: don't keep that session here.
        if (res.ok) await logoutAdmin();
        setError("Wrong username or password");
        return;
      }
      setPassword("");
      setCachedRole(data.role);
      setRole(data.role);
    } catch {
      setError("Could not reach the server. Try again.");
    } finally {
      setBusy(false);
    }
  };

  if (!ready) return null;
  if (role && allow.includes(role)) return children;

  return (
    <Box sx={{ minHeight: "70vh", display: "flex", alignItems: "center", justifyContent: "center", p: 2 }}>
      <Paper component="form" onSubmit={handleLogin} sx={{ p: 3, width: "100%", maxWidth: 360 }} elevation={3}>
        <Typography variant="h6" gutterBottom>
          ⚽ {title}
        </Typography>
        <TextField
          label="Username"
          value={username}
          onChange={(e) => setUsername(e.target.value)}
          autoComplete="username"
          autoFocus
          fullWidth
          margin="dense"
        />
        <TextField
          label="Password"
          type="password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          autoComplete="current-password"
          fullWidth
          margin="dense"
        />
        {error && (
          <Typography color="error" variant="body2" sx={{ mt: 1 }}>
            {error}
          </Typography>
        )}
        <Button type="submit" variant="contained" fullWidth sx={{ mt: 2 }} disabled={busy}>
          {busy ? "Logging in…" : "Log in"}
        </Button>
      </Paper>
    </Box>
  );
}
