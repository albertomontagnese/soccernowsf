import React, { useEffect, useState } from "react";
import { Box, Button, Paper, TextField, Typography } from "@mui/material";

// Simple client-side admin logins.
//   owner: Alberto. Sees everything (/soccernowEdit and /playerConfig).
//   guest: helpers Alberto gives the roster login to. Only /soccernowEdit,
//          and the admin nav never shows /playerConfig to them.
// Note: this only hides pages in the browser; it is not real security.
const ACCOUNTS = [
  { username: "Alberto", password: "ForzaJuve+", role: "owner" },
  { username: "roster", password: "Garfield745", role: "guest" },
];

export const ROLE_EVENT = "soccernow-admin-role";

// 'owner' | 'guest' | null. Browsers logged in before roles existed only
// have isAuthenticated=true, and that was always the owner login.
export function getAdminRole() {
  try {
    if (localStorage.getItem("isAuthenticated") !== "true") return null;
    return localStorage.getItem("adminRole") === "guest" ? "guest" : "owner";
  } catch {
    return null;
  }
}

export function logoutAdmin() {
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

  useEffect(() => {
    setRole(getAdminRole());
    setReady(true);
  }, []);

  const handleLogin = (e) => {
    e.preventDefault();
    // Username is not case-sensitive; password is.
    const account = ACCOUNTS.find(
      (a) => a.username.toLowerCase() === username.trim().toLowerCase() && a.password === password
    );
    if (!account) {
      setError("Wrong username or password");
      return;
    }
    if (!allow.includes(account.role)) {
      setError("Wrong username or password");
      return;
    }
    setError("");
    try {
      localStorage.setItem("isAuthenticated", "true");
      localStorage.setItem("adminRole", account.role);
    } catch {
      // ignore
    }
    setRole(account.role);
    window.dispatchEvent(new Event(ROLE_EVENT));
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
        <Button type="submit" variant="contained" fullWidth sx={{ mt: 2 }}>
          Log in
        </Button>
      </Paper>
    </Box>
  );
}
