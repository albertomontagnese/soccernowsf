import React, { useEffect, useState } from "react";
import { fetchAdminRole, getAdminRole, logoutAdmin, ROLE_EVENT } from "./LoginGate";
import Link from "next/link";
import { useRouter } from "next/router";
import { Box, Button, CssBaseline, GlobalStyles } from "@mui/material";
import { ThemeProvider, createTheme, alpha } from "@mui/material/styles";

// Look of the admin pages (/soccernowEdit, /playerConfig): dark "matchday"
// console that matches the public site (zinc + emerald), instead of the old
// default-MUI tables.
export const PITCH = "#10b981";

export const adminTheme = createTheme({
  palette: {
    mode: "dark",
    primary: { main: PITCH, contrastText: "#04120c" },
    secondary: { main: "#a78bfa" },
    error: { main: "#f87171" },
    warning: { main: "#fbbf24" },
    success: { main: "#34d399" },
    info: { main: "#38bdf8" },
    background: { default: "#09090b", paper: "#18181b" },
    divider: "rgba(255,255,255,0.08)",
    text: { primary: "#f4f4f5", secondary: "#a1a1aa" },
  },
  shape: { borderRadius: 12 },
  typography: {
    fontFamily: 'Inter, ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, sans-serif',
    h5: { fontWeight: 700, letterSpacing: "-0.02em" },
    h6: { fontWeight: 700, letterSpacing: "-0.01em" },
    button: { textTransform: "none", fontWeight: 600 },
  },
  components: {
    MuiPaper: {
      styleOverrides: {
        root: { backgroundImage: "none", border: "1px solid rgba(255,255,255,0.08)" },
      },
    },
    MuiCard: { defaultProps: { elevation: 0 } },
    MuiButton: { defaultProps: { disableElevation: true }, styleOverrides: { root: { borderRadius: 10 } } },
    MuiChip: { styleOverrides: { root: { fontWeight: 600 } } },
    MuiTableCell: {
      styleOverrides: {
        root: { borderColor: "rgba(255,255,255,0.06)" },
        head: { color: "#a1a1aa", fontSize: "0.75rem", textTransform: "uppercase", letterSpacing: "0.04em" },
      },
    },
    MuiAccordion: {
      styleOverrides: {
        root: { borderRadius: 12, "&:before": { display: "none" }, "&.Mui-expanded": { margin: "0 0 8px" } },
      },
    },
    MuiDialog: { styleOverrides: { paper: { borderRadius: 16 } } },
  },
});

const NAV = [
  { href: "/soccernowEdit", label: "Roster" },
  { href: "/playerConfig", label: "Players & balance", ownerOnly: true },
  { href: "/soccernow", label: "Public list" },
];

export default function AdminShell({ children }) {
  const router = useRouter();
  const [role, setRole] = useState(null);
  useEffect(() => {
    const sync = () => setRole(getAdminRole());
    sync();
    fetchAdminRole();
    window.addEventListener(ROLE_EVENT, sync);
    return () => window.removeEventListener(ROLE_EVENT, sync);
  }, []);
  const logout = async () => {
    await logoutAdmin();
    window.location.reload();
  };

  return (
    <ThemeProvider theme={adminTheme}>
      <CssBaseline />
      <GlobalStyles
        styles={{
          body: {
            background: `radial-gradient(1200px 500px at 10% -10%, ${alpha(PITCH, 0.12)}, transparent 60%), #09090b`,
            backgroundAttachment: "fixed",
            minHeight: "100vh",
          },
          // The public table rules in globals.css don't apply here.
          ".admin-shell .MuiTableRow-root.dark-team": { backgroundColor: "transparent !important" },
        }}
      />
      <Box className="admin-shell" sx={{ minHeight: "100vh" }}>
        <Box
          component="header"
          sx={{
            position: "sticky",
            top: 0,
            zIndex: 20,
            backdropFilter: "blur(10px)",
            bgcolor: alpha("#09090b", 0.75),
            borderBottom: "1px solid rgba(255,255,255,0.06)",
          }}
        >
          <Box
            sx={{
              maxWidth: 1240,
              mx: "auto",
              px: { xs: 2, md: 3 },
              height: 56,
              display: "flex",
              alignItems: "center",
              gap: { xs: 0.5, sm: 1 },
            }}
          >
            <Box sx={{ fontWeight: 800, mr: { xs: 1, sm: 3 }, display: "flex", alignItems: "center", gap: 1, whiteSpace: "nowrap" }}>
              <span style={{ fontSize: 20 }}>⚽</span>
              <Box component="span" sx={{ display: { xs: "none", sm: "inline" } }}>
                SoccerNow <Box component="span" sx={{ color: PITCH }}>admin</Box>
              </Box>
            </Box>
            {NAV.filter((item) => !item.ownerOnly || role === "owner").map((item) => {
              const active = router.pathname === item.href;
              return (
                <Link key={item.href} href={item.href} style={{ textDecoration: "none" }}>
                  <Box
                    component="span"
                    sx={{
                      px: { xs: 1, sm: 1.5 },
                      py: 0.75,
                      borderRadius: 2,
                      fontSize: { xs: "0.8rem", sm: "0.875rem" },
                      fontWeight: 600,
                      whiteSpace: "nowrap",
                      color: active ? "#04120c" : "text.secondary",
                      bgcolor: active ? PITCH : "transparent",
                      "&:hover": { color: active ? "#04120c" : "text.primary" },
                    }}
                  >
                    {item.label}
                  </Box>
                </Link>
              );
            })}
            <Box sx={{ flex: 1 }} />
            <Button size="small" color="inherit" onClick={logout} sx={{ color: "text.secondary", display: role ? { xs: "none", sm: "inline-flex" } : "none" }}>
              Log out
            </Button>
          </Box>
        </Box>
        <Box component="main" sx={{ maxWidth: 1240, mx: "auto", px: { xs: 1.5, md: 3 }, py: { xs: 2, md: 4 } }}>
          {children}
        </Box>
      </Box>
    </ThemeProvider>
  );
}
