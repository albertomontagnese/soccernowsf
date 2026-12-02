import React, { useState, useEffect, useMemo } from "react";
import {
  Container,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Paper,
  Button,
  TextField,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  FormControlLabel,
  Checkbox,
  RadioGroup,
  Radio,
  FormLabel,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Autocomplete,
  Accordion,
  AccordionSummary,
  AccordionDetails,
  Chip,
  Tooltip,
  Box,
  IconButton,
  Menu,
  Switch,
  Typography,
} from "@mui/material";
import { alpha } from "@mui/material/styles";
import SwapHorizIcon from "@mui/icons-material/SwapHoriz";
import EditOutlinedIcon from "@mui/icons-material/EditOutlined";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutline";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import ExpandMoreIcon from "@mui/icons-material/ExpandMore";
import DeleteIcon from "@mui/icons-material/Delete";
import {
  allPlayers,
  loadPlayersFromConfig,
  timestampToReadableDate,
  Recap,
  basePlayers,
  renderTableRows,
} from "../helpers/playerData";
import { noCacheHeaders } from "../helpers/misc";
import { GUEST_SLOTS, isGuestSlot, guestSlotInfo, nextGuestName, pickGuestTeam } from "../helpers/guestSlots";

const PITCH = "#10b981";

function formatGameDay(isoDate) {
  const [y, m, d] = isoDate.split("-").map(Number);
  return new Date(y, m - 1, d).toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" });
}

function StatTile({ label, value, sub, tone = "neutral" }) {
  const colors = {
    good: { fg: "#34d399", bg: alpha("#10b981", 0.12) },
    bad: { fg: "#f87171", bg: alpha("#ef4444", 0.12) },
    warn: { fg: "#fbbf24", bg: alpha("#f59e0b", 0.12) },
    neutral: { fg: "#e4e4e7", bg: "rgba(255,255,255,0.04)" },
    info: { fg: "#7dd3fc", bg: alpha("#38bdf8", 0.12) },
  }[tone];
  return (
    <Box sx={{ p: { xs: 1, sm: 1.5 }, borderRadius: 3, bgcolor: colors.bg, border: "1px solid rgba(255,255,255,0.06)", minWidth: 0 }}>
      <Typography variant="caption" sx={{ color: "text.secondary", fontWeight: 600, textTransform: "uppercase", letterSpacing: "0.05em" }}>
        {label}
      </Typography>
      <Typography sx={{ fontSize: { xs: 20, sm: 24 }, fontWeight: 800, color: colors.fg, lineHeight: 1.2 }}>{value}</Typography>
      {sub && (
        <Typography variant="caption" sx={{ color: "text.secondary", display: { xs: "none", sm: "block" }, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
          {sub}
        </Typography>
      )}
    </Box>
  );
}

function Badge({ children, color = "#a1a1aa", bg = "rgba(255,255,255,0.06)", title }) {
  return (
    <Box component="span" title={title} sx={{ px: 0.75, py: 0.1, borderRadius: 1, fontSize: "0.68rem", fontWeight: 700, color, bgcolor: bg, whiteSpace: "nowrap", letterSpacing: "0.02em" }}>
      {children}
    </Box>
  );
}

function PlayerRow({ player, idx, onTogglePaid, onToggleGk, onSwitchTeam, onEdit, onDelete }) {
  const guest = guestSlotInfo(player);
  return (
    <Box
      sx={{
        display: "flex",
        alignItems: "center",
        gap: 1,
        px: 1.25,
        py: 0.75,
        borderRadius: 2,
        bgcolor: player.paid ? "rgba(255,255,255,0.02)" : alpha("#ef4444", 0.08),
        border: "1px solid",
        borderColor: player.paid ? "rgba(255,255,255,0.05)" : alpha("#ef4444", 0.35),
        "&:hover": { bgcolor: "rgba(255,255,255,0.05)" },
        "&:hover .row-actions": { opacity: 1 },
      }}
    >
      <Typography sx={{ width: 20, color: "text.secondary", fontSize: "0.8rem", fontVariantNumeric: "tabular-nums" }}>{idx + 1}</Typography>
      <Box sx={{ flex: 1, minWidth: 0, display: "flex", alignItems: "center", gap: 0.75, flexWrap: "wrap" }}>
        <Typography sx={{ fontWeight: 600, fontSize: "0.92rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: "100%" }}>
          {player.name}
        </Typography>
        {player.goalkeeper && <Badge color="#fbbf24" bg={alpha("#f59e0b", 0.15)}>🧤 GK</Badge>}
        {guest && <Badge color="#7dd3fc" bg={alpha("#38bdf8", 0.15)} title="From outside the group">guest</Badge>}
        {player.manualWaitlist && <Badge>manual waitlist</Badge>}
      </Box>
      <Tooltip title={player.paid ? "Paid. Click to mark unpaid" : "Not paid. Click to mark paid"}>
        <Box
          component="button"
          onClick={onTogglePaid}
          sx={{
            cursor: "pointer",
            border: 0,
            px: 1,
            py: 0.3,
            borderRadius: 999,
            fontSize: "0.72rem",
            fontWeight: 700,
            color: player.paid ? "#34d399" : "#fca5a5",
            bgcolor: player.paid ? alpha("#10b981", 0.15) : alpha("#ef4444", 0.18),
          }}
        >
          {player.paid ? (player.paymentMethod === "Guest" ? "guest" : "paid") : "unpaid"}
        </Box>
      </Tooltip>
      <Box className="row-actions" sx={{ display: "flex", alignItems: "center", opacity: { xs: 1, md: 0.55 }, transition: "opacity .15s" }}>
        <Tooltip title={player.goalkeeper ? "Unmark keeper" : "Mark as keeper"}>
          <IconButton size="small" onClick={onToggleGk} sx={{ fontSize: 15, filter: player.goalkeeper ? "none" : "grayscale(1)", opacity: player.goalkeeper ? 1 : 0.5 }}>
            🧤
          </IconButton>
        </Tooltip>
        <Tooltip title={player.team === "white" ? "Move to dark" : "Move to white"}>
          <IconButton size="small" onClick={onSwitchTeam}>
            <SwapHorizIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Edit">
          <IconButton size="small" onClick={onEdit}>
            <EditOutlinedIcon fontSize="small" />
          </IconButton>
        </Tooltip>
        <Tooltip title="Delete">
          <IconButton size="small" onClick={onDelete} sx={{ "&:hover": { color: "#f87171" } }}>
            <DeleteOutlineIcon fontSize="small" />
          </IconButton>
        </Tooltip>
      </Box>
    </Box>
  );
}

function TeamCard({ title, tone, players, footer, children, rowProps }) {
  const keepers = players.filter((p) => p.goalkeeper).length;
  const unpaid = players.filter((p) => !p.paid).length;
  const swatch = tone === "white" ? "#fafafa" : tone === "dark" ? "#3f3f46" : "#fbbf24";
  return (
    <Paper sx={{ p: { xs: 1.25, sm: 2 }, borderRadius: 4, bgcolor: "#141417" }}>
      <Box sx={{ display: "flex", alignItems: "center", gap: 1, mb: 1.5 }}>
        <Box sx={{ width: 14, height: 14, borderRadius: "50%", bgcolor: swatch, border: "2px solid rgba(255,255,255,0.25)" }} />
        <Typography variant="h6" sx={{ fontSize: "1.05rem" }}>
          {title}
        </Typography>
        <Typography sx={{ color: "text.secondary", fontWeight: 700 }}>
          {tone === "wait" ? players.length : `${players.length}/8`}
        </Typography>
        <Box sx={{ flex: 1 }} />
        {tone !== "wait" && (
          <Badge color={keepers ? "#fbbf24" : "#fca5a5"} bg={keepers ? alpha("#f59e0b", 0.12) : alpha("#ef4444", 0.12)}>
            {keepers ? `🧤 ${keepers} GK` : "no GK"}
          </Badge>
        )}
        {unpaid > 0 && <Badge color="#fca5a5" bg={alpha("#ef4444", 0.12)}>{unpaid} unpaid</Badge>}
      </Box>
      <Box sx={{ display: "flex", flexDirection: "column", gap: 0.75 }}>
        {players.length === 0 && (
          <Typography sx={{ color: "text.secondary", fontSize: "0.85rem", py: 2, textAlign: "center" }}>Nobody yet</Typography>
        )}
        {players.map((player, idx) => (
          <PlayerRow key={player.id || player.name} player={player} idx={idx} {...rowProps(player)} />
        ))}
      </Box>
      {children}
      {footer}
    </Paper>
  );
}

// The weekly roster editor: everything /soccernowEdit shows, as a component
// so /playerConfig can embed the same tools. `onDataChange` fires after any
// edit; bump `refreshKey` to make it re-read the roster.
export default function RosterEditor({ isEditMode = true, embedded = false, onDataChange, refreshKey = 0 }) {
  const [isSmallDevice, setIsSmallDevice] = useState(false);

  const [record, setRecord] = useState({
    id: "",
    name: "",
    money: 0,
    date: "",
    paid: false,
    team: "dark", // Default to dark team
    goalkeeper: false,
  });
  const [payments, setPayments] = useState([]);
  const [editingId, setEditingId] = useState(null);
  const [openAddModal, setOpenAddModal] = useState(false);
  const [whiteTeam, setWhiteTeam] = useState([]);
  const [darkTeam, setDarkTeam] = useState([]);
  const [waitlist, setWaitlist] = useState([]);
  const [theoreticalWaitlist, setTheoreticalWaitlist] = useState([]);
  const [latePayersNotWaitlist, setLatePayersNotWaitlist] = useState([]);
  const [dynamicPlayers, setDynamicPlayers] = useState(allPlayers);
  const [isAutoPrefilled, setIsAutoPrefilled] = useState(false);
  const [swapTargets, setSwapTargets] = useState({});
  const [latePayerSortBy, setLatePayerSortBy] = useState("paymentTime");
  const [latePayerSortDirection, setLatePayerSortDirection] = useState("desc");

  const normalizeName = (value) => (value || "").toLowerCase().trim();

  const defaultTeamByName = useMemo(() => {
    const map = {};
    (dynamicPlayers || []).forEach((player) => {
      if (player?.name) {
        map[normalizeName(player.name)] = player.team || "dark";
      }
    });
    return map;
  }, [dynamicPlayers]);

  const sortedLatePayers = useMemo(() => {
    const rows = [...(latePayersNotWaitlist || [])].map((player) => {
      const paymentTime = parseInt(
        player.latePayerTimestamp || player.paidAt || player.createdAt || player.date || player.id || "0",
        10
      );
      return {
        ...player,
        paymentTime,
        defaultTeam: defaultTeamByName[normalizeName(player.name)] || "dark",
      };
    });

    rows.sort((a, b) => {
      let left;
      let right;
      if (latePayerSortBy === "name") {
        left = (a.name || "").toLowerCase();
        right = (b.name || "").toLowerCase();
      } else if (latePayerSortBy === "defaultTeam") {
        left = a.defaultTeam || "dark";
        right = b.defaultTeam || "dark";
      } else if (latePayerSortBy === "currentTeam") {
        left = a.team || "dark";
        right = b.team || "dark";
      } else {
        left = a.paymentTime || 0;
        right = b.paymentTime || 0;
      }

      if (left < right) return latePayerSortDirection === "asc" ? -1 : 1;
      if (left > right) return latePayerSortDirection === "asc" ? 1 : -1;
      return 0;
    });

    return rows;
  }, [latePayersNotWaitlist, defaultTeamByName, latePayerSortBy, latePayerSortDirection]);

  const getQueueTimestamp = (player) =>
    parseInt(player?.paidAt || player?.createdAt || player?.date || player?.id || "0", 10) || 0;

  const activePlayersForSwap = useMemo(() => {
    return [...(whiteTeam || []), ...(darkTeam || [])].sort(
      (a, b) => getQueueTimestamp(b) - getQueueTimestamp(a)
    );
  }, [whiteTeam, darkTeam]);

  const handleLatePayerSort = (sortKey) => {
    if (latePayerSortBy === sortKey) {
      setLatePayerSortDirection((prev) => (prev === "asc" ? "desc" : "asc"));
      return;
    }
    setLatePayerSortBy(sortKey);
    setLatePayerSortDirection(sortKey === "paymentTime" ? "desc" : "asc");
  };

  const getCurrentThursdayDateLabel = () => {
    const now = new Date();
    const ptNow = new Date(now.toLocaleString("en-US", { timeZone: "America/Los_Angeles" }));
    const day = ptNow.getDay(); // 0 Sun ... 4 Thu ... 6 Sat
    const daysToThursday = day <= 4 ? 4 - day : 11 - day;
    const thursday = new Date(ptNow);
    thursday.setDate(ptNow.getDate() + daysToThursday);
    const year = thursday.getFullYear();
    const month = String(thursday.getMonth() + 1).padStart(2, "0");
    const date = String(thursday.getDate()).padStart(2, "0");
    return `${year}-${month}-${date}`;
  };

  const handleSwapInFromWaitlist = async (waitlistPlayer, swapOutId) => {
    if (!waitlistPlayer?.id) return;
    if (!activePlayersForSwap.length) {
      alert("No active player available to swap out.");
      return;
    }

    const swapOut = activePlayersForSwap.find((p) => p.id === swapOutId);
    if (!swapOut) {
      alert("Select a player to swap out first.");
      return;
    }
    const message = `Swap in ${waitlistPlayer.name} and move ${swapOut.name} to waitlist?`;
    if (!confirm(message)) return;

    try {
      const bringInPayload = {
        ...waitlistPlayer,
        manualWaitlist: false,
      };
      const moveOutPayload = {
        ...swapOut,
        manualWaitlist: true,
      };

      const [bringInRes, moveOutRes] = await Promise.all([
        fetch("/api/soccernowUpdatePayment", {
          method: "PUT",
          body: JSON.stringify(bringInPayload),
          headers: noCacheHeaders,
          cache: "no-cache",
        }),
        fetch("/api/soccernowUpdatePayment", {
          method: "PUT",
          body: JSON.stringify(moveOutPayload),
          headers: noCacheHeaders,
          cache: "no-cache",
        }),
      ]);

      if (!bringInRes.ok || !moveOutRes.ok) {
        console.error("Swap failed", bringInRes.status, moveOutRes.status);
        alert("Swap failed. Please retry.");
        return;
      }

      setSwapTargets((prev) => {
        const next = { ...prev };
        delete next[waitlistPlayer.id];
        return next;
      });
      refreshAfterChange();
    } catch (error) {
      console.error("Error swapping waitlist player:", error);
      alert("Error swapping waitlist player.");
    }
  };

  useEffect(() => {
    const checkDeviceSize = () => {
      const screenWidth = window.innerWidth;
      setIsSmallDevice(screenWidth < 640);
    };

    checkDeviceSize();
    window.addEventListener("resize", checkDeviceSize);

    return () => window.removeEventListener("resize", checkDeviceSize);
  }, []);

  useEffect(() => {
    fetchPaymentsData();
    loadDynamicPlayers();
  }, [isEditMode, refreshKey]);

  const loadDynamicPlayers = async () => {
    try {
      const players = await loadPlayersFromConfig();
      setDynamicPlayers(players);
    } catch (error) {
      console.error('Error loading dynamic players:', error);
      // Keep fallback players if loading fails
    }
  };

  const fetchPaymentsData = async () => {
    try {
      const response = await fetch(
        "/api/soccernowAllPayments?_=" + new Date().getTime(),
        {
          method: "GET",
          headers: noCacheHeaders,
          cache: "no-cache",
        }
      );

      const data = await response.json();

      setPayments(data.data);
      setWhiteTeam(data.whiteTeam);
      setDarkTeam(data.darkTeam);
      setWaitlist(data.waitlist);
      setTheoreticalWaitlist(data.theoreticalWaitlist || []);
      setLatePayersNotWaitlist(data.latePayersNotWaitlist || []);
    } catch (error) {
      console.error("Error fetching data:", error);
    }
  };

  const refreshAfterChange = () => {
    fetchPaymentsData();
    if (onDataChange) onDataChange();
  };

  const guests = useMemo(() => (payments || []).filter(isGuestSlot), [payments]);
  const activeRoster = useMemo(() => [...(whiteTeam || []), ...(darkTeam || [])], [whiteTeam, darkTeam]);
  const unpaidCount = (payments || []).filter((p) => !p.paid).length;
  const keeperCount = activeRoster.filter((p) => p.goalkeeper).length;

  // One click: adds an outside keeper (GK 1, then GK 2) or an extra player.
  // The record counts toward the 8v8 roster, is marked paid (guests don't
  // Venmo) and uses the private default rating for its slot.
  const handleAddGuest = async (kind) => {
    let slot = kind;
    if (kind === "gk") {
      const used = new Set(guests.map((g) => g.slot));
      slot = !used.has("gk1") ? "gk1" : !used.has("gk2") ? "gk2" : null;
      if (!slot) {
        alert("Both guest keeper spots (GK 1 and GK 2) are already in this week.");
        return;
      }
    }
    const info = GUEST_SLOTS[slot];
    const now = Date.now();
    const newRecord = {
      name: nextGuestName(slot, payments || []),
      money: 7,
      date: now,
      paid: true,
      paymentMethod: "Guest",
      team: pickGuestTeam(slot, whiteTeam || [], darkTeam || []),
      teamOverridden: true,
      goalkeeper: info.goalkeeper,
      slot,
      slotSource: "manual",
    };
    const response = await fetch("/api/soccernowUpdatePayment", {
      method: "POST",
      body: JSON.stringify(newRecord),
      headers: noCacheHeaders,
      cache: "no-cache",
    });
    if (!response.ok) {
      alert("Could not add the guest. Please retry.");
      return;
    }
    refreshAfterChange();
  };

  const handleEdit = (id) => {
    const editedRecord = payments.find((payment) => payment.id === id);
    setRecord({ ...editedRecord, originalTeam: editedRecord.team });
    setEditingId(id);
  };

  const handleCancelEdit = () => {
    setRecord({
      id: "",
      name: "",
      money: 0,
      date: "",
      paid: false,
      team: "dark",
      goalkeeper: false,
    });
    setEditingId(null);
  };

  const handleSaveEdit = async () => {
    let updatedRecord = { ...record };
    
    // If team was changed in the edit modal, mark as overridden
    if (record.originalTeam && record.team !== record.originalTeam) {
      updatedRecord.teamOverridden = true;
      console.log(`Manual team change in edit modal for ${record.name}: ${record.originalTeam} -> ${record.team}`);
    }
    
    // Remove the temporary originalTeam field before saving
    delete updatedRecord.originalTeam;
    
    const response = await fetch("/api/soccernowUpdatePayment", {
      method: "PUT",
      body: JSON.stringify(updatedRecord),
      headers: noCacheHeaders,
      cache: "no-cache",
    });

    if (response.ok) {
      console.log("Record updated successfully");
      refreshAfterChange();
      setRecord({
        id: "",
        name: "",
        money: 0,
        date: "",
        paid: false,
        team: "dark",
        goalkeeper: false,
      });
      setEditingId(null);
    } else {
      console.error("Error updating record");
    }
  };

  const handleAddRecord = async () => {
    setOpenAddModal(true);
  };

  const handleAddBaseRecords = async () => {
    let players = basePlayers;

    players = players.map((player) => ({
      ...player,
      date: player.date.getTime(),
    }));

    try {
      // Use batch endpoint for faster bulk inserts
      const response = await fetch("/api/soccernowBatchPayments", {
        method: "POST",
        body: JSON.stringify({ payments: players }),
        headers: noCacheHeaders,
        cache: "no-cache",
      });

      if (response.ok) {
        console.log(`All ${players.length} base records added successfully`);
        refreshAfterChange();
      } else {
        console.error("Error adding base records:", await response.text());
      }
    } catch (error) {
      console.error("Error adding base records:", error);
    }
  };

  const handleResetToDefaultTeams = async () => {
    if (!confirm("Reset all team assignments to player config defaults? This will remove manual overrides.")) {
      return;
    }
    
    try {
      for (const payment of payments) {
        // Reset teamOverridden to false to trigger default team assignment
        const resetPayment = { 
          ...payment, 
          teamOverridden: false 
        };
        
        const response = await fetch("/api/soccernowUpdatePayment", {
          method: "PUT",
          body: JSON.stringify(resetPayment),
          headers: noCacheHeaders,
          cache: "no-cache",
        });
        
        if (!response.ok) {
          console.error(`Error resetting team for ${payment.name}:`, response.status);
        }
      }
      
      console.log("All team assignments reset to defaults");
      refreshAfterChange(); // refresh data after resetting
    } catch (error) {
      console.error("Error resetting team assignments:", error);
    }
  };

  const handleDelete = async (id) => {
    const target = payments.find((p) => p.id === id);
    if (!confirm(`Delete ${target?.name || "this record"} from this week?`)) return;
    const response = await fetch("/api/soccernowDeletePayment", {
      method: "POST",
      body: JSON.stringify({ id }),
      headers: noCacheHeaders,
      cache: "no-cache",
    });

    if (response.ok) {
      console.log("Record deleted successfully");
      refreshAfterChange();
    } else {
      console.error("Error deleting record");
    }
  };

  const handleCloseAddModal = () => {
    setOpenAddModal(false);
    setIsAutoPrefilled(false); // Reset auto-prefill indicator when closing modal
  };

  const handleInputChange = (e) => {
    const { name, value, type, checked } = e.target;
    let newValue = value;
    
    if (type === "checkbox") {
      newValue = checked ? true : false;
    }

    setRecord({ ...record, [name]: newValue });
  };

  const handleSaveNewRecord = async () => {
    try {
      if (!record || !record?.name) {
        console.error("No player selected or player name is missing.");
        alert("Please select or enter a player name");
        return;
      }

      const newRecord = {
        name: record?.name,
        money: 7,
        date: Date.now(),
        paid: record.paid,
        team: record.team,
        goalkeeper: Boolean(record.goalkeeper),
      };

      const response = await fetch("/api/soccernowUpdatePayment", {
        method: "POST",
        body: JSON.stringify(newRecord),
        headers: noCacheHeaders,
        cache: "no-cache",
      });

      if (response.ok) {
        console.log("New record added successfully");
        refreshAfterChange();
        setOpenAddModal(false);
        setRecord({
          id: "",
          name: "",
          money: 0,
          date: "",
          paid: false,
          team: "dark",
          goalkeeper: false,
        });
      } else {
        console.error("Error adding new record");
      }
    } catch (error) {
      console.error("Error adding new record:", error);
    }
  };

  const handleInlineUpdate = async (id, field, value) => {
    const payment = payments.find(p => p.id === id);
    if (!payment) return;

    let updatedPayment = { ...payment, [field]: value };
    
    // If changing team, mark as manually overridden
    if (field === 'team') {
      updatedPayment.teamOverridden = true;
      console.log(`Manual team change for ${payment.name}: ${payment.team} -> ${value}`);
    }
    
    const response = await fetch("/api/soccernowUpdatePayment", {
      method: "PUT",
      body: JSON.stringify(updatedPayment),
      headers: noCacheHeaders,
      cache: "no-cache",
    });

    if (response.ok) {
      console.log(`${field} updated successfully`);
      refreshAfterChange();
    } else {
      console.error(`Error updating ${field}`);
    }
  };

  const [moreAnchor, setMoreAnchor] = useState(null);
  const editingRecordOpen = Boolean(isEditMode && editingId);

  const rowProps = (player) => ({
    onTogglePaid: () => handleInlineUpdate(player.id, "paid", !player.paid),
    onToggleGk: () => handleInlineUpdate(player.id, "goalkeeper", !player.goalkeeper),
    onSwitchTeam: () => handleInlineUpdate(player.id, "team", player.team === "white" ? "dark" : "white"),
    onEdit: () => handleEdit(player.id),
    onDelete: () => handleDelete(player.id),
  });

  const whiteCount = (whiteTeam || []).length;
  const darkCount = (darkTeam || []).length;
  const waitCount = (waitlist || []).length;

  const editContent = (
    <>
      {/* Header */}
      <Box sx={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: 2, mb: 2 }}>
        <Box sx={{ flex: "1 1 260px" }}>
          <Typography variant="overline" sx={{ color: PITCH, fontWeight: 700, letterSpacing: "0.12em" }}>
            Next game
          </Typography>
          <Typography variant="h5" sx={{ fontSize: { xs: "1.4rem", md: "1.75rem" } }}>
            {formatGameDay(getCurrentThursdayDateLabel())}
          </Typography>
        </Box>
        <Box sx={{ display: "flex", gap: 1, flexWrap: "wrap" }}>
          <Button variant="contained" onClick={handleAddRecord}>+ Add player</Button>
          <Tooltip title="Outside keeper (GK 1, then GK 2). Counts in the roster, marked paid, rating 8.5 (private).">
            <Button variant="outlined" onClick={() => handleAddGuest("gk")}>🧤 Guest GK</Button>
          </Tooltip>
          <Tooltip title="Outside extra player. Counts in the roster, marked paid, rating 6 (private).">
            <Button variant="outlined" onClick={() => handleAddGuest("extra")}>➕ Guest extra</Button>
          </Tooltip>
          <IconButton onClick={(e) => setMoreAnchor(e.currentTarget)} sx={{ border: "1px solid rgba(255,255,255,0.12)", borderRadius: 2.5 }}>
            <MoreHorizIcon />
          </IconButton>
          <Menu anchorEl={moreAnchor} open={Boolean(moreAnchor)} onClose={() => setMoreAnchor(null)}>
            <MenuItem onClick={() => { setMoreAnchor(null); handleAddBaseRecords(); }}>Add Alberto + keepers (new week)</MenuItem>
            <MenuItem onClick={() => { setMoreAnchor(null); handleResetToDefaultTeams(); }}>🔄 Reset teams to player defaults</MenuItem>
          </Menu>
        </Box>
      </Box>

      {/* Stats */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "repeat(3, 1fr)", md: "repeat(6, 1fr)" }, gap: 1, mb: 2.5 }}>
        <StatTile label="White" value={`${whiteCount}/8`} tone={whiteCount >= 8 ? "good" : "warn"} sub={whiteCount >= 8 ? "full" : `${8 - whiteCount} missing`} />
        <StatTile label="Dark" value={`${darkCount}/8`} tone={darkCount >= 8 ? "good" : "warn"} sub={darkCount >= 8 ? "full" : `${8 - darkCount} missing`} />
        <StatTile label="Keepers" value={`${keeperCount}/2`} tone={keeperCount >= 2 ? "good" : "bad"} sub={keeperCount >= 2 ? "covered" : "need keepers"} />
        <StatTile label="Unpaid" value={unpaidCount} tone={unpaidCount === 0 ? "good" : "bad"} sub={unpaidCount === 0 ? "all paid" : "see links below"} />
        <StatTile label="Waitlist" value={waitCount} tone={waitCount ? "warn" : "neutral"} sub={waitCount ? "swap below" : "empty"} />
        <StatTile label="Guests" value={guests.length} tone={guests.length ? "info" : "neutral"} sub={guests.length ? guests.map((g) => g.name.replace(/^Guest /, "")).join(", ") : "none"} />
      </Box>

      {/* Teams */}
      <Box sx={{ display: "grid", gridTemplateColumns: { xs: "1fr", md: "1fr 1fr" }, gap: 2, mb: 2 }}>
        <TeamCard title="White" tone="white" players={whiteTeam || []} rowProps={rowProps} />
        <TeamCard title="Dark" tone="dark" players={darkTeam || []} rowProps={rowProps} />
      </Box>

      {waitCount > 0 && (
        <Box sx={{ mb: 2 }}>
          <TeamCard title="Waitlist" tone="wait" players={waitlist || []} rowProps={rowProps}>
            <Box sx={{ mt: 2, pt: 1.5, borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              <Typography variant="subtitle2" sx={{ mb: 1 }}>Swap someone in</Typography>
              <div className="space-y-2">
                  {waitlist.map((player) => (
                    <div key={`swap-${player.id}`} className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="min-w-[180px]">{player.name}</span>
                      <Autocomplete
                        size="small"
                        sx={{ minWidth: 260 }}
                        options={activePlayersForSwap}
                        value={
                          activePlayersForSwap.find((candidate) => candidate.id === swapTargets[player.id]) || null
                        }
                        onChange={(event, newValue) => {
                          const selectedId = newValue?.id || "";
                          setSwapTargets((prev) => ({
                            ...prev,
                            [player.id]: selectedId,
                          }));
                          if (selectedId) {
                            handleSwapInFromWaitlist(player, selectedId);
                          }
                        }}
                        getOptionLabel={(option) =>
                          `${option.name} (${option.team === "white" ? "🏳️" : "🏴"})`
                        }
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            label="Swap Out (filter)"
                            placeholder="Type player name..."
                          />
                        )}
                      />
                    </div>
                  ))}
              </div>
              <Typography variant="caption" sx={{ color: "text.secondary" }}>
                Pick who to swap out; it applies immediately.
              </Typography>
            </Box>
          </TeamCard>
        </Box>
      )}

      {isEditMode && payments.filter(p => !p.paid).length > 0 && (
        <Accordion disableGutters defaultExpanded={false} sx={{ mb: 1, bgcolor: "background.paper" }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <strong>💸 Venmo requests for unpaid players ({payments.filter(p => !p.paid).length})</strong>
          </AccordionSummary>
          <AccordionDetails sx={{ p: 1 }}>
        <Paper elevation={0} sx={{ p: 1, bgcolor: "transparent", border: "none" }}>
          <p className="text-sm text-zinc-400 mb-3">
            Click to open Venmo request for each player, or copy all links below.
          </p>
          <div className="space-y-2">
            {payments.filter(p => !p.paid).map(player => {
              const playerConfig = dynamicPlayers.find(dp => 
                dp.name?.toLowerCase().trim() === player.name?.toLowerCase().trim()
              );
              const venmoHandle = playerConfig?.venmoHandle?.replace('@', '') || '';
              const requestUrl = venmoHandle 
                ? `https://venmo.com/${venmoHandle}?txn=charge&amount=7&note=Soccer%20Thu%20${encodeURIComponent(player.name)}`
                : null;
              
              return (
                <div key={player.id} className="flex items-center gap-2">
                  <span className="w-40 truncate">{player.name}</span>
                  {venmoHandle ? (
                    <>
                      <a 
                        href={requestUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-400 hover:underline text-sm"
                      >
                        @{venmoHandle}
                      </a>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => window.open(requestUrl, '_blank')}
                        style={{ fontSize: '0.7rem' }}
                      >
                        Request $7
                      </Button>
                    </>
                  ) : (
                    <span className="text-zinc-500 text-sm italic">
                      No Venmo handle set - <a href="/playerConfig" className="text-sky-400 hover:underline">add in config</a>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
          
          {/* Copy all Venmo handles for bulk message */}
          {payments.filter(p => !p.paid).some(player => {
            const pc = dynamicPlayers.find(dp => dp.name?.toLowerCase().trim() === player.name?.toLowerCase().trim());
            return pc?.venmoHandle;
          }) && (
            <div className="mt-4 pt-4 border-t border-orange-200">
              <Button
                variant="contained"
                size="small"
                onClick={() => {
                  const handles = payments
                    .filter(p => !p.paid)
                    .map(player => {
                      const pc = dynamicPlayers.find(dp => dp.name?.toLowerCase().trim() === player.name?.toLowerCase().trim());
                      return pc?.venmoHandle?.replace('@', '');
                    })
                    .filter(Boolean);
                  const text = handles.map(h => `@${h}`).join(', ');
                  navigator.clipboard.writeText(text);
                  alert(`Copied ${handles.length} Venmo handles: ${text}`);
                }}
                style={{ backgroundColor: '#008CFF' }}
              >
                📋 Copy All Venmo Handles
              </Button>
            </div>
          )}
        </Paper>
          </AccordionDetails>
        </Accordion>
      )}
      {isEditMode && waitlist.length > 0 && (
        <Accordion disableGutters defaultExpanded={false} sx={{ mb: 1, bgcolor: "background.paper" }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <strong>💸 Waitlist refund / request links ({waitlist.length})</strong>
          </AccordionSummary>
          <AccordionDetails sx={{ p: 1 }}>
        <Paper elevation={0} sx={{ p: 1, bgcolor: "transparent", border: "none" }}>
          <p className="text-sm text-zinc-300 mb-3">
            One-click Venmo links for each waitlist player ($7).
          </p>
          <div className="space-y-2">
            {waitlist.map((player) => {
              const playerConfig = dynamicPlayers.find(
                (dp) => dp.name?.toLowerCase().trim() === player.name?.toLowerCase().trim()
              );
              const venmoHandle = playerConfig?.venmoHandle?.replace("@", "") || "";
              const gameDateLabel = getCurrentThursdayDateLabel();
              const refundUrl = venmoHandle
                ? `https://venmo.com/${venmoHandle}?txn=pay&amount=7&note=${encodeURIComponent(
                    `Soccer waitlist refund ${gameDateLabel} - ${player.name}`
                  )}`
                : null;
              const requestUrl = venmoHandle
                ? `https://venmo.com/${venmoHandle}?txn=charge&amount=7&note=${encodeURIComponent(
                    `Soccer waitlist request ${gameDateLabel} - ${player.name}`
                  )}`
                : null;

              return (
                <div key={`refund-${player.id}`} className="flex items-center gap-2 text-sm">
                  <span className="min-w-[180px]">{player.name}</span>
                  {venmoHandle ? (
                    <>
                      <a
                        href={refundUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-sky-400 hover:underline"
                      >
                        @{venmoHandle}
                      </a>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => window.open(refundUrl, "_blank")}
                      >
                        Refund $7
                      </Button>
                      <Button
                        size="small"
                        variant="outlined"
                        onClick={() => window.open(requestUrl, "_blank")}
                      >
                        Request $7
                      </Button>
                    </>
                  ) : (
                    <span className="text-zinc-500 italic">
                      No Venmo handle - add in <a href="/playerConfig" className="text-sky-400 hover:underline">playerConfig</a>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </Paper>
          </AccordionDetails>
        </Accordion>
      )}
      {isEditMode && (
        <Accordion disableGutters defaultExpanded={false} sx={{ mb: 1, bgcolor: "background.paper" }}>
          <AccordionSummary expandIcon={<ExpandMoreIcon />}>
            <strong>📋 Theoretical waitlist and late payers</strong>
          </AccordionSummary>
          <AccordionDetails sx={{ p: 1 }}>
        <Paper elevation={0} sx={{ p: 1, bgcolor: "transparent", border: "none" }}>
          {theoreticalWaitlist.length === 0 ? (
            <p className="text-sm text-emerald-400">No theoretical waitlist right now.</p>
          ) : (
            <TableContainer component={Paper} className="mb-2">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>Order</TableCell>
                    <TableCell>Name</TableCell>
                    <TableCell>Payment Time</TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {theoreticalWaitlist.map((player, idx) => (
                    <TableRow key={player.id || `${player.name}-${idx}`}>
                      <TableCell>{player.theoreticalWaitlistOrder || idx + 1}</TableCell>
                      <TableCell>{player.name}</TableCell>
                      <TableCell>
                        {timestampToReadableDate(
                          player.theoreticalQueueTimestamp || player.paidAt || player.createdAt || player.date,
                          true
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
          {sortedLatePayers.length > 0 && (
            <TableContainer component={Paper} className="mt-3">
              <Table size="small">
                <TableHead>
                  <TableRow>
                    <TableCell>
                      <Button
                        size="small"
                        onClick={() => handleLatePayerSort("paymentTime")}
                      >
                        Payment Time
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        onClick={() => handleLatePayerSort("name")}
                      >
                        Name
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        onClick={() => handleLatePayerSort("defaultTeam")}
                      >
                        Default Team
                      </Button>
                    </TableCell>
                    <TableCell>
                      <Button
                        size="small"
                        onClick={() => handleLatePayerSort("currentTeam")}
                      >
                        Current Team
                      </Button>
                    </TableCell>
                  </TableRow>
                </TableHead>
                <TableBody>
                  {sortedLatePayers.map((player, idx) => (
                    <TableRow key={player.id || `${player.name}-${idx}`}>
                      <TableCell>
                        {timestampToReadableDate(player.paymentTime || player.date, true)}
                      </TableCell>
                      <TableCell>{player.name}</TableCell>
                      <TableCell>{player.defaultTeam === "white" ? "🏳️ White" : "🏴 Dark"}</TableCell>
                      <TableCell>{player.team === "white" ? "🏳️ White" : "🏴 Dark"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </TableContainer>
          )}
        </Paper>
          </AccordionDetails>
        </Accordion>
      )}

      <Dialog open={openAddModal} onClose={handleCloseAddModal} fullWidth maxWidth="xs">
        <DialogTitle>Add player to this week</DialogTitle>
        <DialogContent>
          <Autocomplete
            className="mb-5"
            value={record.name}
            onChange={(event, newValue) => {
              if (!newValue) {
                newValue = "";
                // Reset to default values when clearing
                setRecord((prevRecord) => ({
                  ...prevRecord,
                  name: "",
                  team: "dark", // default team
                  goalkeeper: false, // default goalkeeper status
                }));
                setIsAutoPrefilled(false);
                return;
              }

              const playerName = typeof newValue === "string" ? newValue : newValue?.name;
              
              // Find matching player in dynamicPlayers to get their preferences
              const matchingPlayer = dynamicPlayers.find(player => 
                (typeof player === "string" ? player : player.name) === playerName
              );

              if (matchingPlayer && typeof matchingPlayer === "object") {
                // Auto-prefill with player's preferences
                // Check both goalkeeper field and position field for goalkeeper status
                const isGoalkeeper = matchingPlayer.goalkeeper || matchingPlayer.position === "goalkeeper";
                
                setRecord((prevRecord) => ({
                  ...prevRecord,
                  name: playerName,
                  team: matchingPlayer.team || "dark", // Use player's preferred team or default to dark
                  goalkeeper: isGoalkeeper, // Use goalkeeper status or check position
                }));
                setIsAutoPrefilled(true);
                // Clear auto-prefill indicator after 3 seconds
                setTimeout(() => setIsAutoPrefilled(false), 3000);
              } else {
                // No matching player found, just set the name
                setRecord((prevRecord) => ({
                  ...prevRecord,
                  name: playerName,
                }));
                setIsAutoPrefilled(false);
              }
            }}
            options={dynamicPlayers}
            getOptionLabel={(option) =>
              typeof option === "string" ? option : option.name
            }
            onInputChange={(event, newValue) => {
              if (!newValue) {
                newValue = "";
              }
              setRecord((prevRecord) => ({
                ...prevRecord,
                name: typeof newValue === "string" ? newValue : newValue?.name,
              }));
            }}
            inputValue={record?.name}
            freeSolo
            renderInput={(params) => (
              <TextField 
                {...params} 
                variant="outlined" 
                label="Player Name"
                placeholder="Start typing or select a player (auto-fills preferences)"
              />
            )}
          />

          {isAutoPrefilled && (
            <div style={{ 
              color: '#4caf50', 
              fontSize: '0.875rem', 
              marginBottom: '16px',
              display: 'flex',
              alignItems: 'center',
              gap: '4px'
            }}>
              ✓ Auto-filled team preference and goalkeeper status
            </div>
          )}

          <FormControlLabel
            control={
              <Checkbox
                name="paid"
                checked={record.paid}
                onChange={handleInputChange}
              />
            }
            label="Paid"
          />
          <FormControl className="mr-4">
            <InputLabel id="team-label">Team</InputLabel>
            <Select
              labelId="team-label"
              name="team"
              value={record.team}
              onChange={handleInputChange}
            >
              <MenuItem value="white">White</MenuItem>
              <MenuItem value="dark">Dark</MenuItem>
            </Select>
          </FormControl>
          <FormControlLabel
            control={
              <Checkbox
                name="goalkeeper"
                checked={record.goalkeeper}
                onChange={handleInputChange}
              />
            }
            label="Goalkeeper 🧤"
          />
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCloseAddModal} color="primary">
            Cancel
          </Button>
          <Button onClick={handleSaveNewRecord} variant="contained">
            Add
          </Button>
        </DialogActions>
      </Dialog>

      {/* Edit record */}
      <Dialog open={editingRecordOpen} onClose={handleCancelEdit} fullWidth maxWidth="xs">
        <DialogTitle>Edit {record?.name || "player"}</DialogTitle>
        <DialogContent sx={{ display: "flex", flexDirection: "column", gap: 2, pt: "8px !important" }}>
          <Autocomplete
            value={record?.name || ""}
            onChange={(event, newValue) => {
              setRecord((prev) => ({ ...prev, name: typeof newValue === "string" ? newValue || "" : newValue?.name || "" }));
            }}
            onInputChange={(event, newValue) => setRecord((prev) => ({ ...prev, name: newValue || "" }))}
            inputValue={record?.name || ""}
            options={dynamicPlayers}
            getOptionLabel={(option) => (typeof option === "string" ? option : option?.name || "")}
            freeSolo
            renderInput={(params) => <TextField {...params} label="Name" fullWidth />}
          />
          <FormControl fullWidth>
            <InputLabel id="edit-team-label">Team</InputLabel>
            <Select labelId="edit-team-label" label="Team" name="team" value={record?.team || "dark"} onChange={handleInputChange}>
              <MenuItem value="white">🏳️ White</MenuItem>
              <MenuItem value="dark">🏴 Dark</MenuItem>
            </Select>
          </FormControl>
          <Box sx={{ display: "flex", gap: 2, flexWrap: "wrap" }}>
            <FormControlLabel control={<Switch name="paid" checked={Boolean(record?.paid)} onChange={handleInputChange} />} label="Paid" />
            <FormControlLabel
              control={<Switch name="goalkeeper" checked={record?.goalkeeper === true || record?.goalkeeper === "true"} onChange={handleInputChange} />}
              label="Goalkeeper 🧤"
            />
            <FormControlLabel
              control={<Switch name="manualWaitlist" checked={Boolean(record?.manualWaitlist)} onChange={handleInputChange} />}
              label="On waitlist"
            />
          </Box>
          <Typography variant="caption" sx={{ color: "text.secondary" }}>
            Added {record?.id ? timestampToReadableDate(record.id, true) : "N/A"}
            {record?.paymentMethod ? ` · ${record.paymentMethod}` : ""}
          </Typography>
        </DialogContent>
        <DialogActions>
          <Button onClick={handleCancelEdit}>Cancel</Button>
          <Button variant="contained" onClick={handleSaveEdit}>Save</Button>
        </DialogActions>
      </Dialog>
    </>
  );

  const publicContent = (
    <>
      <Recap payments={payments} darkTeam={darkTeam} whiteTeam={whiteTeam} waitlist={waitlist} />
      <TableContainer component={Paper}>
        <Table size={isEditMode ? "small" : "medium"}>
          <TableHead>
            <TableRow className="bg-yellow-200 ">
              {isEditMode && !editingId && !isSmallDevice && <TableCell>Date</TableCell>}
              <TableCell> Name ({payments.length} tot)</TableCell>
              {isEditMode && !editingId && !isSmallDevice && <TableCell>$</TableCell>}
              <TableCell>Paid</TableCell>
              <TableCell>{isEditMode ? "Team" : "Jersey Color"}</TableCell>
              {isEditMode && <TableCell>GK</TableCell>}
              {isEditMode && <TableCell>Edit</TableCell>}
            </TableRow>
          </TableHead>
          <TableBody>
            {isEditMode && (
              <TableRow>
                <TableCell colSpan={isEditMode ? (editingId || isSmallDevice ? 5 : 7) : 3} sx={{ bgcolor: "#f4f4f5", fontWeight: 700, py: 0.75 }}>
                  🏳️ White ({(whiteTeam || []).length}/8)
                </TableCell>
              </TableRow>
            )}
            {renderTableRows(
              whiteTeam,
              isEditMode,
              editingId,
              record,
              handleInputChange,
              setRecord,
              dynamicPlayers,
              handleSaveEdit,
              handleCancelEdit,
              handleEdit,
              handleDelete,
              isSmallDevice,
              handleInlineUpdate
            )}
            {isEditMode && (
              <TableRow>
                <TableCell colSpan={isEditMode ? (editingId || isSmallDevice ? 5 : 7) : 3} sx={{ bgcolor: "#27272a", color: "#fff", fontWeight: 700, py: 0.75 }}>
                  🏴 Dark ({(darkTeam || []).length}/8)
                </TableCell>
              </TableRow>
            )}
            {renderTableRows(
              darkTeam,
              isEditMode,
              editingId,
              record,
              handleInputChange,
              setRecord,
              dynamicPlayers,
              handleSaveEdit,
              handleCancelEdit,
              handleEdit,
              handleDelete,
              isSmallDevice,
              handleInlineUpdate
            )}
            {(payments.length > 16 || (waitlist || []).length > 0) && (
              <TableRow className="bg-yellow-100">
                <TableCell colSpan={isEditMode ? (editingId || isSmallDevice ? 5 : 7) : 3} sx={{ fontWeight: 700, py: 0.75 }}>
                  🚧 Waiting list ({(waitlist || []).length})
                </TableCell>
              </TableRow>
            )}
            {(payments.length > 16 || (waitlist || []).length > 0) && renderTableRows(
                  waitlist,
                  isEditMode,
                  editingId,
                  record,
                  handleInputChange,
                  setRecord,
                  dynamicPlayers,
                  handleSaveEdit,
                  handleCancelEdit,
                  handleEdit,
                  handleDelete,
                  isSmallDevice,
                  handleInlineUpdate
                )}
          </TableBody>
        </Table>
        {(payments.length > 16 || (waitlist || []).length > 0) && (
          <>
            {isEditMode && waitlist.length > 0 && (
              <Paper className="p-3 mt-2" style={{ backgroundColor: "#fff8e1" }}>
                <div className="text-sm font-semibold mb-2">Manual Waitlist Actions</div>
                <div className="space-y-1">
                  {waitlist.map((player) => (
                    <div key={`swap-${player.id}`} className="flex items-center gap-2 text-sm">
                      <span className="min-w-[180px]">{player.name}</span>
                      <Autocomplete
                        size="small"
                        sx={{ minWidth: 260 }}
                        options={activePlayersForSwap}
                        value={
                          activePlayersForSwap.find((candidate) => candidate.id === swapTargets[player.id]) || null
                        }
                        onChange={(event, newValue) => {
                          const selectedId = newValue?.id || "";
                          setSwapTargets((prev) => ({
                            ...prev,
                            [player.id]: selectedId,
                          }));
                          if (selectedId) {
                            handleSwapInFromWaitlist(player, selectedId);
                          }
                        }}
                        getOptionLabel={(option) =>
                          `${option.name} (${option.team === "white" ? "🏳️" : "🏴"})`
                        }
                        renderInput={(params) => (
                          <TextField
                            {...params}
                            label="Swap Out (filter)"
                            placeholder="Type player name..."
                          />
                        )}
                      />
                    </div>
                  ))}
                </div>
                <div className="text-xs text-gray-600 mt-2">
                  Pick who to swap out; selection applies immediately.
                </div>
              </Paper>
            )}

          </>
        )}
      </TableContainer>
    </>
  );

  if (isEditMode) return <div>{editContent}</div>;
  return (
    <Container maxWidth="lg" className="view-mode ">
      {publicContent}
    </Container>
  );
}
