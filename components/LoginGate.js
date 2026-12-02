import React, { useEffect, useState } from "react";
import { Box, Button, Paper, TextField, Typography } from "@mui/material";

// Same simple admin login the edit pages always used. Shared so
// /soccernowEdit and /playerConfig behave the same (one login unlocks both).
const HARDCODED_USERNAME = "Alberto";
const HARDCODED_PASSWORD = "ForzaJuve+";

export default function LoginGate({ title = "Admin login", children }) {
  const [ready, setReady] = useState(false);
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    try {
      setIsAuthenticated(localStorage.getItem("isAuthenticated") === "true");
    } catch {
      // storage blocked: just ask to log in
    }
    setReady(true);
  }, []);

  const handleLogin = (e) => {
    e.preventDefault();
    // Username is not case-sensitive; password is.
    if (username.trim().toLowerCase() === HARDCODED_USERNAME.toLowerCase() && password === HARDCODED_PASSWORD) {
      setIsAuthenticated(true);
      setError("");
      try {
        localStorage.setItem("isAuthenticated", "true");
      } catch {
        // ignore
      }
    } else {
      setError("Wrong username or password");
    }
  };

  if (!ready) return null;
  if (isAuthenticated) return children;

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
