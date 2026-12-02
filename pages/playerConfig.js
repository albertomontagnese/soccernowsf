import React, { useState, useEffect } from 'react';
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
  Typography,
  Box,
  Card,
  CardContent,
  Grid,
  Chip,
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  Snackbar,
  Alert,
  IconButton,
  Tooltip,
} from '@mui/material';
import SwapHorizIcon from '@mui/icons-material/SwapHoriz';
import Head from 'next/head';
import AdminShell from '../components/AdminShell';
import { noCacheHeaders } from '../helpers/misc';
import { guestSlotInfo, isGuestSlot, ratingFor } from '../helpers/guestSlots';
import RosterEditor from '../components/RosterEditor';
import LoginGate from '../components/LoginGate';

function PlayerConfigPage() {
  const [saveStatus, setSaveStatus] = useState(null); // { severity, text }
  const [rosterRefreshKey, setRosterRefreshKey] = useState(0);
  const [players, setPlayers] = useState([]);
  const [editingPlayer, setEditingPlayer] = useState(null);
  const [editingField, setEditingField] = useState(null); // Track which field is being edited
  const [openAddModal, setOpenAddModal] = useState(false);
  const [currentGameData, setCurrentGameData] = useState(null);
  const [newPlayer, setNewPlayer] = useState({
    name: '',
    venmoFullName: '',
    venmoHandle: '', // @username for Venmo requests
    whatsAppName: '',
    team: 'dark', // Default to dark team
    rating: 7.0,
    position: 'midfielder',
    goalkeeper: false,
    paid: false,
    favorite: false
  });
  const [searchTerm, setSearchTerm] = useState('');
  const [teamFilter, setTeamFilter] = useState('all');
  const [positionFilter, setPositionFilter] = useState('all');
  const [sortBy, setSortBy] = useState('name');
  const [sortOrder, setSortOrder] = useState('asc');
  const [editingAnalysisRating, setEditingAnalysisRating] = useState(null);
  const [editingAnalysisPosition, setEditingAnalysisPosition] = useState(null);
  const [ratingFilter, setRatingFilter] = useState(7.5);
  const [votedRatings, setVotedRatings] = useState({}); // Map of playerName -> avgRating from votes

  useEffect(() => {
    fetchPlayersConfig();
    fetchCurrentGameData();
    fetchVotedRatings();
  }, []);

  const fetchPlayersConfig = async () => {
    try {
      const response = await fetch('/api/playerConfig', {
        method: 'GET',
        headers: noCacheHeaders,
      });
      const data = await response.json();
      setPlayers(data.players || []);
    } catch (error) {
      console.error('Error fetching players config:', error);
    }
  };

  const fetchCurrentGameData = async () => {
    try {
      const response = await fetch('/api/soccernowAllPayments?_=' + Date.now(), {
        method: 'GET',
        headers: noCacheHeaders,
      });
      const data = await response.json();
      setCurrentGameData(data);
    } catch (error) {
      console.error('Error fetching current game data:', error);
    }
  };

  const fetchVotedRatings = async () => {
    try {
      const response = await fetch('/api/votes?action=leaderboard', {
        method: 'GET',
        headers: noCacheHeaders,
      });
      const data = await response.json();
      // Create a map of playerName -> voted rating data
      const ratingsMap = {};
      (data.allPlayers || []).forEach(player => {
        ratingsMap[player.name] = {
          avgRating: player.avgRating,
          totalVotes: player.totalVotes
        };
      });
      setVotedRatings(ratingsMap);
    } catch (error) {
      console.error('Error fetching voted ratings:', error);
    }
  };

  const autoSavePlayersConfig = async (updatedPlayers) => {
    try {
      const response = await fetch('/api/playerConfig', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...noCacheHeaders,
        },
        body: JSON.stringify({ players: updatedPlayers }),
      });

      if (!response.ok) {
        console.error('Auto-save failed:', response.statusText);
        setSaveStatus({ severity: 'error', text: `Not saved (${response.status}). Refresh and retry.` });
      } else {
        setSaveStatus({ severity: 'success', text: 'Saved' });
      }
    } catch (error) {
      console.error('Auto-save error:', error);
      setSaveStatus({ severity: 'error', text: 'Not saved: network error' });
    }
  };

  const handleEditField = (player, field) => {
    setEditingPlayer({ ...player });
    setEditingField(`${player.name}-${field}`);
  };

  const handleSaveEdit = (overridePlayer = null) => {
    const playerToSave = overridePlayer || editingPlayer;
    if (!playerToSave) return;
    
    const updatedPlayers = players.map(p => 
      p.name === playerToSave.name ? playerToSave : p
    );
    setPlayers(updatedPlayers);
    setEditingPlayer(null);
    setEditingField(null);
    // Auto-save after edit
    autoSavePlayersConfig(updatedPlayers);
  };

  const handleCancelEdit = () => {
    setEditingPlayer(null);
    setEditingField(null);
  };

  const handleFieldKeyDown = (e) => {
    if (e.key === 'Enter') {
      handleSaveEdit();
    } else if (e.key === 'Escape') {
      handleCancelEdit();
    }
  };

  const handleFieldBlur = () => {
    // Save on blur (when clicking outside the field)
    handleSaveEdit();
  };

  const handleAddPlayer = () => {
    setOpenAddModal(true);
  };

  const handleSaveNewPlayer = async () => {
    if (!newPlayer.name.trim()) {
      alert('Player name is required');
      return;
    }
    
    try {
      // Check if we should auto-populate data for this player
      const shouldAutoPopulate = !newPlayer.venmoFullName && !newPlayer.whatsAppName;
      
      let finalPlayer = { ...newPlayer };
      
      if (shouldAutoPopulate) {
        // Try to auto-populate player data
        try {
          const response = await fetch('/api/syncNewPlayers', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
            },
            body: JSON.stringify({
              playerName: newPlayer.name,
              venmoName: newPlayer.name
            })
          });
          
          if (response.ok) {
            const result = await response.json();
            if (result.success && result.player) {
              // Use auto-populated data but keep manual overrides
              finalPlayer = {
                ...result.player,
                ...newPlayer, // Manual input takes precedence
                name: newPlayer.name // Always use the manually entered name
              };
              console.log('Auto-populated player data:', finalPlayer);
            }
          }
        } catch (autoPopError) {
          console.error('Auto-population failed, using manual data:', autoPopError);
          // Continue with manual data if auto-population fails
        }
      }
      
      const updatedPlayers = [...players, finalPlayer];
      setPlayers(updatedPlayers);
      setNewPlayer({
        name: '',
        venmoFullName: '',
        venmoHandle: '',
        whatsAppName: '',
        team: 'dark',
        rating: 7.0,
        position: 'midfielder',
        goalkeeper: false,
        paid: false,
        favorite: false
      });
      setOpenAddModal(false);
      // Auto-save after adding new player
      autoSavePlayersConfig(updatedPlayers);
    } catch (error) {
      console.error('Error saving new player:', error);
      alert('Error saving player. Please try again.');
    }
  };

  const handleDeletePlayer = (playerName) => {
    if (confirm(`Are you sure you want to delete ${playerName}?`)) {
      const updatedPlayers = players.filter(p => p.name !== playerName);
      setPlayers(updatedPlayers);
      // Auto-save after deletion
      autoSavePlayersConfig(updatedPlayers);
    }
  };

  const handleAnalysisRatingUpdate = (playerName, newRating) => {
    const existingPlayerIndex = players.findIndex(p => p.name === playerName);
    
    if (existingPlayerIndex !== -1) {
      // Player exists in config - update their rating
      const updatedPlayers = players.map(p => 
        p.name === playerName ? {...p, rating: parseFloat(newRating)} : p
      );
      setPlayers(updatedPlayers);
      autoSavePlayersConfig(updatedPlayers);
    } else {
      // Player doesn't exist in config - create new player entry
      const newPlayer = {
        name: playerName,
        venmoFullName: playerName,
        whatsAppName: playerName,
        team: 'white', // Default team
        rating: parseFloat(newRating),
        position: 'midfielder', // Default position
        goalkeeper: false,
        paid: false,
        favorite: false
      };
      
      const updatedPlayers = [...players, newPlayer];
      setPlayers(updatedPlayers);
      autoSavePlayersConfig(updatedPlayers);
    }
    
    setEditingAnalysisRating(null);
  };

  const handleAnalysisPositionUpdate = (playerName, newPosition) => {
    const existingPlayerIndex = players.findIndex(p => p.name === playerName);
    
    if (existingPlayerIndex !== -1) {
      // Player exists in config - update their position
      const updatedPlayers = players.map(p => 
        p.name === playerName ? {
          ...p, 
          position: newPosition,
          goalkeeper: newPosition === 'goalkeeper' ? true : p.goalkeeper
        } : p
      );
      setPlayers(updatedPlayers);
      autoSavePlayersConfig(updatedPlayers);
    } else {
      // Player doesn't exist in config - create new player entry
      const newPlayer = {
        name: playerName,
        venmoFullName: playerName,
        whatsAppName: playerName,
        team: 'white', // Default team
        rating: 7.0, // Default rating
        position: newPosition,
        goalkeeper: newPosition === 'goalkeeper',
        paid: false,
        favorite: false
      };
      
      const updatedPlayers = [...players, newPlayer];
      setPlayers(updatedPlayers);
      autoSavePlayersConfig(updatedPlayers);
    }
    
    setEditingAnalysisPosition(null);
  };

  const handleGameTeamSwitch = async (playerName, currentTeam) => {
    try {
      // Find the player in current game data to get their payment ID
      const allGamePlayers = [...(currentGameData?.whiteTeam || []), ...(currentGameData?.darkTeam || [])];
      const gamePlayer = allGamePlayers.find(p => p.name === playerName);
      
      if (!gamePlayer) {
        console.error(`Player ${playerName} not found in current game`);
        return;
      }

      const newTeam = currentTeam === 'white' ? 'dark' : 'white';
      
      // Update the payment record with team override
      const updatedPayment = {
        ...gamePlayer,
        team: newTeam,
        teamOverridden: true
      };
      
      const response = await fetch('/api/soccernowUpdatePayment', {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          ...noCacheHeaders,
        },
        body: JSON.stringify(updatedPayment),
      });

      if (response.ok) {
        console.log(`${playerName} switched from ${currentTeam} to ${newTeam} team`);
        // Refresh the current game data and the roster editor below
        fetchCurrentGameData();
        setRosterRefreshKey((k) => k + 1);
      } else {
        console.error(`Failed to switch team for ${playerName}`);
      }
    } catch (error) {
      console.error('Error switching team:', error);
    }
  };

  const getTeamAnalysis = () => {
    if (!currentGameData) return null;

    const { whiteTeam, darkTeam } = currentGameData;
    
    const analyzeTeam = (team, teamName) => {
      if (!team || !Array.isArray(team)) {
        return {
          name: teamName,
          players: [],
          avgRating: '0.0',
          totalPlayers: 0,
          positions: {}
        };
      }
      
      const teamPlayers = team.map(gamePlayer => {
        // Guests (outside keepers / extras) have no profile: use the slot's
        // private default rating (keeper 8.5, extra 6).
        if (isGuestSlot(gamePlayer)) {
          const info = guestSlotInfo(gamePlayer);
          return {
            ...gamePlayer,
            rating: ratingFor(gamePlayer),
            position: info.goalkeeper ? 'goalkeeper' : 'midfielder',
            goalkeeper: info.goalkeeper || Boolean(gamePlayer.goalkeeper),
            guest: true,
          };
        }
        const configPlayer = players.find(p => p.name === gamePlayer.name);
        return configPlayer || { ...gamePlayer, rating: 7.0, position: 'midfielder' };
      });

      const avgRating = teamPlayers.length > 0 
        ? teamPlayers.reduce((sum, p) => sum + p.rating, 0) / teamPlayers.length 
        : 0;

      const positions = teamPlayers.reduce((acc, p) => {
        acc[p.position] = (acc[p.position] || 0) + 1;
        return acc;
      }, {});

      return {
        name: teamName,
        players: teamPlayers,
        avgRating: avgRating.toFixed(1),
        totalPlayers: teamPlayers.length,
        positions
      };
    };

    const whiteAnalysis = analyzeTeam(whiteTeam, 'White');
    const darkAnalysis = analyzeTeam(darkTeam, 'Dark');

    return { white: whiteAnalysis, dark: darkAnalysis };
  };

  const analysis = getTeamAnalysis();

  // Filter and sort players
  const getFilteredAndSortedPlayers = () => {
    let filteredPlayers = players.filter(player => {
      const matchesSearch = player.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           player.venmoFullName?.toLowerCase().includes(searchTerm.toLowerCase()) ||
                           player.whatsAppName?.toLowerCase().includes(searchTerm.toLowerCase());
      const matchesTeam = teamFilter === 'all' || player.team === teamFilter;
      const matchesPosition = positionFilter === 'all' || player.position === positionFilter;
      
      return matchesSearch && matchesTeam && matchesPosition;
    });

    // Sort players
    filteredPlayers.sort((a, b) => {
      // Always show favorites first
      if (a.favorite !== b.favorite) {
        return b.favorite - a.favorite;
      }

      let aValue = a[sortBy];
      let bValue = b[sortBy];

      if (sortBy === 'name' || sortBy === 'venmoFullName' || sortBy === 'whatsAppName' || sortBy === 'position') {
        aValue = (aValue || '').toLowerCase();
        bValue = (bValue || '').toLowerCase();
      }

      if (sortOrder === 'asc') {
        return aValue < bValue ? -1 : aValue > bValue ? 1 : 0;
      } else {
        return aValue > bValue ? -1 : aValue < bValue ? 1 : 0;
      }
    });

    return filteredPlayers;
  };

  const displayedPlayers = getFilteredAndSortedPlayers();

  const teamTotals = (t) => {
    const ps = t?.players || [];
    const total = ps.reduce((sum, p) => sum + (p.rating || 0), 0);
    return {
      count: ps.length,
      total,
      avg: ps.length ? total / ps.length : 0,
      gks: ps.filter((p) => p.goalkeeper).length,
      defenders: ps.filter((p) => p.position === 'defender').length,
      high: ps.filter((p) => (p.rating || 0) >= ratingFilter).length,
    };
  };
  const W = analysis ? teamTotals(analysis.white) : null;
  const D = analysis ? teamTotals(analysis.dark) : null;
  const whiteShare = W && D && W.total + D.total > 0 ? (W.total / (W.total + D.total)) * 100 : 50;

  const POSITION_COLORS = {
    goalkeeper: '#fbbf24',
    defender: '#60a5fa',
    midfielder: '#a78bfa',
    striker: '#f472b6',
  };

  const renderCompare = (label, w, d, { fmt = (v) => v, alert = null, tolerance = 0 } = {}) => {
    const same = Math.abs(w - d) <= tolerance;
    return (
      <Box sx={{ p: 1.5, borderRadius: 3, bgcolor: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.06)' }}>
        <Typography variant="caption" sx={{ color: 'text.secondary', fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
          {label}
        </Typography>
        <Box sx={{ display: 'flex', alignItems: 'baseline', gap: 1, mt: 0.25 }}>
          <Typography sx={{ fontWeight: 800, fontSize: 20 }}>{fmt(w)}</Typography>
          <Typography sx={{ color: 'text.secondary' }}>vs</Typography>
          <Typography sx={{ fontWeight: 800, fontSize: 20 }}>{fmt(d)}</Typography>
          <Box sx={{ flex: 1 }} />
          <Typography sx={{ fontSize: 13, fontWeight: 700, color: alert ? '#f87171' : same ? '#34d399' : '#fbbf24' }}>
            {alert || (same ? 'even' : 'uneven')}
          </Typography>
        </Box>
      </Box>
    );
  };

  const renderTeamCard = (team, tone) => {
    const totals = tone === 'white' ? W : D;
    const other = tone === 'white' ? 'dark' : 'white';
    return (
      <Paper sx={{ p: { xs: 1.5, sm: 2 }, borderRadius: 4, height: '100%', bgcolor: '#141417' }}>
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 1, mb: 1.5 }}>
          <Box sx={{ width: 14, height: 14, borderRadius: '50%', bgcolor: tone === 'white' ? '#fafafa' : '#3f3f46', border: '2px solid rgba(255,255,255,0.25)' }} />
          <Typography variant="h6" sx={{ fontSize: '1.05rem' }}>{tone === 'white' ? 'White' : 'Dark'}</Typography>
          <Typography sx={{ color: 'text.secondary', fontWeight: 700 }}>{totals.count} players</Typography>
        </Box>
        <Box sx={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 1, mb: 1.5 }}>
          {[
            ['Avg', totals.avg.toFixed(1)],
            ['Total', totals.total.toFixed(1)],
            ['GK', totals.gks],
            [`≥${ratingFilter}`, totals.high],
          ].map(([k, v]) => (
            <Box key={k} sx={{ p: 1, borderRadius: 2, bgcolor: 'rgba(255,255,255,0.04)', textAlign: 'center' }}>
              <Typography sx={{ fontSize: 18, fontWeight: 800 }}>{v}</Typography>
              <Typography variant="caption" sx={{ color: 'text.secondary' }}>{k}</Typography>
            </Box>
          ))}
        </Box>
        <Box sx={{ display: 'flex', flexWrap: 'wrap', gap: 0.75, mb: 1.5 }}>
          {Object.entries(team.positions).map(([position, count]) => (
            <Chip
              key={position}
              label={`${position} ${count}`}
              size="small"
              sx={{ bgcolor: 'rgba(255,255,255,0.05)', color: POSITION_COLORS[position] || 'text.primary' }}
            />
          ))}
        </Box>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 0.5 }}>
          {team.players.map((player, idx) => {
            const high = (player.rating || 0) >= ratingFilter;
            const key = `${tone}-${player.name}`;
            return (
              <Box
                key={idx}
                sx={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 1,
                  px: 1.25,
                  py: 0.6,
                  borderRadius: 2,
                  bgcolor: high ? 'rgba(16,185,129,0.10)' : 'rgba(255,255,255,0.02)',
                  border: '1px solid',
                  borderColor: high ? 'rgba(16,185,129,0.35)' : 'rgba(255,255,255,0.05)',
                }}
              >
                <Typography sx={{ flex: 1, minWidth: 0, fontWeight: 600, fontSize: '0.9rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {player.goalkeeper ? '🧤 ' : ''}{player.name}
                  {player.guest && <Box component="span" sx={{ ml: 0.75, fontSize: '0.68rem', color: '#7dd3fc' }}>guest</Box>}
                </Typography>
                {editingAnalysisPosition === key ? (
                  <Select
                    size="small"
                    value={player.position}
                    onChange={(e) => handleAnalysisPositionUpdate(player.name, e.target.value)}
                    onClose={() => setEditingAnalysisPosition(null)}
                    autoFocus
                    defaultOpen
                    sx={{ fontSize: '0.75rem', height: 28 }}
                  >
                    <MenuItem value="goalkeeper">Goalkeeper</MenuItem>
                    <MenuItem value="defender">Defender</MenuItem>
                    <MenuItem value="midfielder">Midfielder</MenuItem>
                    <MenuItem value="striker">Striker</MenuItem>
                  </Select>
                ) : (
                  <Chip
                    label={player.position}
                    size="small"
                    onClick={player.guest ? undefined : () => setEditingAnalysisPosition(key)}
                    sx={{ fontSize: '0.7rem', height: 22, bgcolor: 'transparent', border: '1px solid rgba(255,255,255,0.12)', color: POSITION_COLORS[player.position] || 'text.secondary' }}
                  />
                )}
                {!player.guest && (
                  <Tooltip title={`Move to ${other}`}>
                    <IconButton size="small" onClick={() => handleGameTeamSwitch(player.name, tone)}>
                      <SwapHorizIcon fontSize="small" />
                    </IconButton>
                  </Tooltip>
                )}
                {editingAnalysisRating === key ? (
                  <TextField
                    type="number"
                    inputProps={{ min: 1, max: 10, step: 0.1 }}
                    defaultValue={player.rating}
                    onBlur={(e) => handleAnalysisRatingUpdate(player.name, e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') handleAnalysisRatingUpdate(player.name, e.target.value);
                      if (e.key === 'Escape') setEditingAnalysisRating(null);
                    }}
                    size="small"
                    sx={{ width: 72 }}
                    autoFocus
                  />
                ) : (
                  <Box
                    component="button"
                    onClick={() => !player.guest && setEditingAnalysisRating(key)}
                    title={player.guest ? 'Guest default rating (keeper 8.5, extra 6)' : 'Click to edit rating'}
                    sx={{
                      minWidth: 44,
                      border: 0,
                      cursor: player.guest ? 'default' : 'pointer',
                      borderRadius: 1.5,
                      px: 0.75,
                      py: 0.25,
                      fontWeight: 800,
                      fontSize: '0.85rem',
                      color: high ? '#34d399' : '#e4e4e7',
                      bgcolor: 'rgba(255,255,255,0.06)',
                    }}
                  >
                    {player.rating || 'N/A'}
                  </Box>
                )}
              </Box>
            );
          })}
        </Box>
      </Paper>
    );
  };

  return (
    <Box>
      <Box sx={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 2, mb: 2.5 }}>
        <Box sx={{ flex: '1 1 280px' }}>
          <Typography variant="overline" sx={{ color: '#10b981', fontWeight: 700, letterSpacing: '0.12em' }}>
            Private · only you see ratings
          </Typography>
          <Typography variant="h5" sx={{ fontSize: { xs: '1.4rem', md: '1.75rem' } }}>Players & balance</Typography>
        </Box>
        <Box sx={{ display: 'flex', gap: 0.75, flexWrap: 'wrap' }}>
          {[
            ['#this-week', 'Teams'],
            ['#balance', 'Balance'],
            ['#roster', 'Roster'],
            ['#players', 'All players'],
          ].map(([href, label]) => (
            <Chip key={href} label={label} component="a" href={href} clickable size="small" variant="outlined" />
          ))}
        </Box>
      </Box>

      {analysis && (
        <>
          {/* Teams */}
          <Box id="this-week" sx={{ scrollMarginTop: 72, mb: 2 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 1.5, mb: 1.5, flexWrap: 'wrap' }}>
              <Typography variant="h6">This week's teams</Typography>
              <Box sx={{ flex: 1 }} />
              <Typography variant="body2" color="text.secondary">Highlight rating ≥</Typography>
              <TextField
                type="number"
                value={ratingFilter}
                onChange={(e) => setRatingFilter(parseFloat(e.target.value) || 0)}
                inputProps={{ min: 0, max: 10, step: 0.1 }}
                size="small"
                sx={{ width: 84 }}
              />
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' }, gap: 2 }}>
              {renderTeamCard(analysis.white, 'white')}
              {renderTeamCard(analysis.dark, 'dark')}
            </Box>
          </Box>

          {/* Team Balance */}
          <Paper id="balance" sx={{ scrollMarginTop: 72, p: { xs: 1.5, sm: 2.5 }, borderRadius: 4, mb: 3, bgcolor: '#141417' }}>
            <Typography variant="h6" gutterBottom>⚖️ Team Balance & Statistics</Typography>
            <Box sx={{ mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between', mb: 0.5 }}>
                <Typography sx={{ fontWeight: 700 }}>White {whiteShare.toFixed(1)}%</Typography>
                <Typography sx={{ color: 'text.secondary', fontSize: 13 }}>
                  {Math.abs(whiteShare - 50) < 1.5 ? '✅ balanced' : whiteShare > 50 ? 'White stronger' : 'Dark stronger'}
                </Typography>
                <Typography sx={{ fontWeight: 700 }}>{(100 - whiteShare).toFixed(1)}% Dark</Typography>
              </Box>
              <Box sx={{ height: 12, borderRadius: 999, overflow: 'hidden', display: 'flex', bgcolor: '#3f3f46' }}>
                <Box sx={{ width: `${whiteShare}%`, bgcolor: '#fafafa', transition: 'width .4s' }} />
              </Box>
            </Box>
            <Box sx={{ display: 'grid', gridTemplateColumns: { xs: '1fr', sm: '1fr 1fr', md: 'repeat(3, 1fr)' }, gap: 1 }}>
              {renderCompare('Average rating', W.avg, D.avg, { fmt: (v) => v.toFixed(1), tolerance: 0.2 })}
              {renderCompare('Total rating', W.total, D.total, { fmt: (v) => v.toFixed(1), tolerance: 2 })}
              {renderCompare('Players', W.count, D.count)}
              {renderCompare('Goalkeepers', W.gks, D.gks, {
                alert: W.gks === 0 ? 'White no GK' : D.gks === 0 ? 'Dark no GK' : null,
              })}
              {renderCompare('Defenders', W.defenders, D.defenders, {
                alert: W.defenders < 2 ? 'White < 2' : D.defenders < 2 ? 'Dark < 2' : null,
              })}
              {renderCompare(`High rated (≥${ratingFilter})`, W.high, D.high)}
            </Box>
          </Paper>
        </>
      )}

      {/* This week's roster: the same tools as /soccernowEdit (add players,
          guest keepers/extras, paid, team, GK, waitlist). Edits here refresh
          the analysis above. */}
      <Box id="roster" sx={{ scrollMarginTop: 72, mb: 4 }}>
        <RosterEditor isEditMode embedded onDataChange={fetchCurrentGameData} refreshKey={rosterRefreshKey} />
      </Box>

      {/* Player Management */}
      <Box sx={{ mb: 1.5, display: 'flex', gap: 1, flexWrap: 'wrap', alignItems: 'center' }} id="players">
        <Typography variant="h6" sx={{ mr: 'auto', scrollMarginTop: 72 }}>All players</Typography>
        <Button variant="contained" onClick={handleAddPlayer}>
          + New player
        </Button>
        <Button 
          variant="outlined" 
          color="secondary"
          onClick={async () => {
            try {
              const response = await fetch('/api/syncNewPlayers', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' }
              });
              const result = await response.json();
              if (result.success) {
                alert(`Synced ${result.playersCreated} new players from payments!`);
                fetchPlayersConfig(); // Refresh the list
              } else {
                alert('Sync failed: ' + result.message);
              }
            } catch (error) {
              console.error('Sync error:', error);
              alert('Failed to sync new players');
            }
          }}
        >
          🔄 Sync from payments
        </Button>
      </Box>

      {/* Filtering and Sorting Controls */}
      <Paper sx={{ p: 1.5, mb: 1.5, position: 'sticky', top: 64, zIndex: 4, borderRadius: 3, bgcolor: 'rgba(24,24,27,0.92)', backdropFilter: 'blur(8px)' }}>
        <Grid container spacing={2} alignItems="center">
          <Grid item xs={12} sm={6} md={3}>
            <TextField
              fullWidth
              size="small"
              label="Search players"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Name, Venmo, WhatsApp..."
            />
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Team</InputLabel>
              <Select
                value={teamFilter}
                label="Team"
                onChange={(e) => setTeamFilter(e.target.value)}
              >
                <MenuItem value="all">All Teams</MenuItem>
                <MenuItem value="white">🏳️ White</MenuItem>
                <MenuItem value="dark">🏴 Dark</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Position</InputLabel>
              <Select
                value={positionFilter}
                label="Position"
                onChange={(e) => setPositionFilter(e.target.value)}
              >
                <MenuItem value="all">All Positions</MenuItem>
                <MenuItem value="goalkeeper">Goalkeeper</MenuItem>
                <MenuItem value="defender">Defender</MenuItem>
                <MenuItem value="midfielder">Midfielder</MenuItem>
                <MenuItem value="striker">Striker</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Sort By</InputLabel>
              <Select
                value={sortBy}
                label="Sort By"
                onChange={(e) => setSortBy(e.target.value)}
              >
                <MenuItem value="name">Name</MenuItem>
                <MenuItem value="rating">Rating</MenuItem>
                <MenuItem value="position">Position</MenuItem>
                <MenuItem value="team">Team</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12} sm={6} md={2}>
            <FormControl fullWidth size="small">
              <InputLabel>Order</InputLabel>
              <Select
                value={sortOrder}
                label="Order"
                onChange={(e) => setSortOrder(e.target.value)}
              >
                <MenuItem value="asc">A-Z / Low-High</MenuItem>
                <MenuItem value="desc">Z-A / High-Low</MenuItem>
              </Select>
            </FormControl>
          </Grid>
          <Grid item xs={12}>
            <Typography variant="body2" color="text.secondary">
              Showing {displayedPlayers.length} of {players.length} players
              {displayedPlayers.filter(p => p.favorite).length > 0 && ` • ${displayedPlayers.filter(p => p.favorite).length} favorites`}
            </Typography>
          </Grid>
        </Grid>
      </Paper>

      {/* Players Table */}
      <TableContainer component={Paper} sx={{ borderRadius: 3, mb: 4 }}>
        <Table size="small">
          <TableHead>
            <TableRow sx={{ '& th': { fontWeight: 700, bgcolor: '#141417' } }}>
              <TableCell>⭐</TableCell>
              <TableCell>Name</TableCell>
              <TableCell title="Your manual rating for team balancing">Admin Rating</TableCell>
              <TableCell title="Average rating from player votes">Voted Rating</TableCell>
              <TableCell>Position</TableCell>
              <TableCell>Preferred Team</TableCell>
              <TableCell>Venmo Handle</TableCell>
              <TableCell>Venmo Name</TableCell>
              <TableCell>WhatsApp Name</TableCell>
              <TableCell>Actions</TableCell>
            </TableRow>
          </TableHead>
          <TableBody>
            {displayedPlayers.map((player) => (
              <TableRow key={player.name} hover sx={{ bgcolor: player.favorite ? 'rgba(251,191,36,0.07)' : 'inherit' }}>
                <TableCell 
                  onClick={() => {
                    const updatedPlayers = players.map(p => 
                      p.name === player.name ? {...p, favorite: !p.favorite} : p
                    );
                    setPlayers(updatedPlayers);
                    autoSavePlayersConfig(updatedPlayers);
                  }} 
                  sx={{ cursor: 'pointer', textAlign: 'center', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}
                >
                  <span style={{ fontSize: '18px' }}>
                    {player.favorite ? '⭐' : '☆'}
                  </span>
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'name')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-name` ? (
                    <TextField
                      value={editingPlayer.name}
                      onChange={(e) => setEditingPlayer({...editingPlayer, name: e.target.value})}
                      onBlur={handleFieldBlur}
                      onKeyDown={handleFieldKeyDown}
                      size="small"
                      autoFocus
                      fullWidth
                    />
                  ) : (
                    player.name
                  )}
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'rating')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-rating` ? (
                    <TextField
                      type="number"
                      inputProps={{ min: 1, max: 10, step: 0.1 }}
                      value={editingPlayer.rating}
                      onChange={(e) => setEditingPlayer({...editingPlayer, rating: parseFloat(e.target.value) || 0})}
                      onBlur={handleFieldBlur}
                      onKeyDown={handleFieldKeyDown}
                      size="small"
                      autoFocus
                      fullWidth
                    />
                  ) : (
                    <span style={{ fontWeight: 800, color: (player.rating || 0) >= 8 ? '#34d399' : undefined }}>{player.rating || '-'}</span>
                  )}
                </TableCell>
                <TableCell sx={{ color: 'text.secondary' }}>
                  {votedRatings[player.name] ? (
                    <span title={`${votedRatings[player.name].totalVotes} votes`}>
                      {votedRatings[player.name].avgRating.toFixed(1)}
                      <span style={{ fontSize: '0.7rem', marginLeft: '4px', color: '#999' }}>
                        ({votedRatings[player.name].totalVotes})
                      </span>
                    </span>
                  ) : (
                    <span style={{ color: '#52525b' }}>-</span>
                  )}
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'position')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-position` ? (
                    <FormControl size="small" fullWidth>
                      <Select
                        value={editingPlayer.position}
                        onChange={(e) => {
                          const updatedPlayer = {...editingPlayer, position: e.target.value};
                          setEditingPlayer(updatedPlayer);
                          // Save immediately with the updated player
                          handleSaveEdit(updatedPlayer);
                        }}
                        autoFocus
                      >
                        <MenuItem value="goalkeeper">Goalkeeper</MenuItem>
                        <MenuItem value="defender">Defender</MenuItem>
                        <MenuItem value="midfielder">Midfielder</MenuItem>
                        <MenuItem value="striker">Striker</MenuItem>
                      </Select>
                    </FormControl>
                  ) : (
                    <Chip 
                      label={player.position} 
                      size="small"
                      color={player.position === 'goalkeeper' ? 'warning' : 'default'}
                    />
                  )}
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'team')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-team` ? (
                    <FormControl size="small" fullWidth>
                      <Select
                        value={editingPlayer.team}
                        onChange={(e) => {
                          const updatedPlayer = {...editingPlayer, team: e.target.value};
                          setEditingPlayer(updatedPlayer);
                          // Save immediately with the updated player
                          handleSaveEdit(updatedPlayer);
                        }}
                        autoFocus
                      >
                        <MenuItem value="white">🏳️ White</MenuItem>
                        <MenuItem value="dark">🏴 Dark</MenuItem>
                      </Select>
                    </FormControl>
                  ) : (
                    player.team === 'white' ? '🏳️ White' : '🏴 Dark'
                  )}
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'venmoHandle')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-venmoHandle` ? (
                    <TextField
                      value={editingPlayer.venmoHandle || ''}
                      onChange={(e) => setEditingPlayer({...editingPlayer, venmoHandle: e.target.value})}
                      onBlur={handleFieldBlur}
                      onKeyDown={handleFieldKeyDown}
                      size="small"
                      autoFocus
                      fullWidth
                      placeholder="@username"
                    />
                  ) : (
                    player.venmoHandle ? `@${player.venmoHandle.replace('@', '')}` : <em style={{color: '#52525b'}}>add</em>
                  )}
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'venmoFullName')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-venmoFullName` ? (
                    <TextField
                      value={editingPlayer.venmoFullName}
                      onChange={(e) => setEditingPlayer({...editingPlayer, venmoFullName: e.target.value})}
                      onBlur={handleFieldBlur}
                      onKeyDown={handleFieldKeyDown}
                      size="small"
                      autoFocus
                      fullWidth
                    />
                  ) : (
                    player.venmoFullName || <em style={{color: '#52525b'}}>add</em>
                  )}
                </TableCell>
                <TableCell onClick={() => handleEditField(player, 'whatsAppName')} sx={{ cursor: 'pointer', '&:hover': { bgcolor: 'rgba(255,255,255,0.04)' } }}>
                  {editingField === `${player.name}-whatsAppName` ? (
                    <TextField
                      value={editingPlayer.whatsAppName}
                      onChange={(e) => setEditingPlayer({...editingPlayer, whatsAppName: e.target.value})}
                      onBlur={handleFieldBlur}
                      onKeyDown={handleFieldKeyDown}
                      size="small"
                      autoFocus
                      fullWidth
                    />
                  ) : (
                    player.whatsAppName || <em style={{color: '#52525b'}}>add</em>
                  )}
                </TableCell>
                <TableCell>
                  <Button size="small" color="error" onClick={() => handleDeletePlayer(player.name)}>
                    Delete
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </TableContainer>

      {/* Add Player Modal */}
      <Dialog open={openAddModal} onClose={() => setOpenAddModal(false)} maxWidth="sm" fullWidth>
        <DialogTitle>Add New Player</DialogTitle>
        <DialogContent>
          <TextField
            autoFocus
            margin="dense"
            label="Name"
            fullWidth
            variant="outlined"
            value={newPlayer.name}
            onChange={(e) => setNewPlayer({...newPlayer, name: e.target.value})}
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="Venmo Handle (@username)"
            fullWidth
            variant="outlined"
            value={newPlayer.venmoHandle}
            onChange={(e) => setNewPlayer({...newPlayer, venmoHandle: e.target.value})}
            placeholder="@johndoe"
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="Venmo Full Name"
            fullWidth
            variant="outlined"
            value={newPlayer.venmoFullName}
            onChange={(e) => setNewPlayer({...newPlayer, venmoFullName: e.target.value})}
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="WhatsApp Name"
            fullWidth
            variant="outlined"
            value={newPlayer.whatsAppName}
            onChange={(e) => setNewPlayer({...newPlayer, whatsAppName: e.target.value})}
            sx={{ mb: 2 }}
          />
          <TextField
            margin="dense"
            label="Rating (1-10)"
            type="number"
            inputProps={{ min: 1, max: 10, step: 0.1 }}
            fullWidth
            variant="outlined"
            value={newPlayer.rating}
            onChange={(e) => setNewPlayer({...newPlayer, rating: parseFloat(e.target.value)})}
            sx={{ mb: 2 }}
          />
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>Position</InputLabel>
            <Select
              value={newPlayer.position}
              label="Position"
              onChange={(e) => setNewPlayer({...newPlayer, position: e.target.value})}
            >
              <MenuItem value="goalkeeper">Goalkeeper</MenuItem>
              <MenuItem value="defender">Defender</MenuItem>
              <MenuItem value="midfielder">Midfielder</MenuItem>
              <MenuItem value="striker">Striker</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth sx={{ mb: 2 }}>
            <InputLabel>Preferred Team</InputLabel>
            <Select
              value={newPlayer.team}
              label="Preferred Team"
              onChange={(e) => setNewPlayer({...newPlayer, team: e.target.value})}
            >
              <MenuItem value="white">🏳️ White</MenuItem>
              <MenuItem value="dark">🏴 Dark</MenuItem>
            </Select>
          </FormControl>
          <FormControl fullWidth>
            <InputLabel>Favorite Player</InputLabel>
            <Select
              value={newPlayer.favorite ? 'true' : 'false'}
              label="Favorite Player"
              onChange={(e) => setNewPlayer({...newPlayer, favorite: e.target.value === 'true'})}
            >
              <MenuItem value="false">☆ Regular Player</MenuItem>
              <MenuItem value="true">⭐ Favorite Player</MenuItem>
            </Select>
          </FormControl>
        </DialogContent>
        <DialogActions>
          <Button onClick={() => setOpenAddModal(false)}>Cancel</Button>
          <Button onClick={handleSaveNewPlayer} variant="contained">Add Player</Button>
        </DialogActions>
      </Dialog>

      <Snackbar
        open={Boolean(saveStatus)}
        autoHideDuration={saveStatus?.severity === 'error' ? 6000 : 1500}
        onClose={() => setSaveStatus(null)}
        anchorOrigin={{ vertical: 'bottom', horizontal: 'center' }}
      >
        {saveStatus ? (
          <Alert severity={saveStatus.severity} variant="filled" onClose={() => setSaveStatus(null)}>
            {saveStatus.text}
          </Alert>
        ) : <span />}
      </Snackbar>
    </Box>
  );
}

function PlayerConfig() {
  return (
    <AdminShell>
      <Head>
        <title>Players · SoccerNow admin</title>
      </Head>
      <LoginGate title="SoccerNow admin" allow={["owner"]}>
        <PlayerConfigPage />
      </LoginGate>
    </AdminShell>
  );
}

export default PlayerConfig;