import { getSoccerWeek, filterToWeek, latestRecordPerName, buildActiveTeams } from '../../helpers/soccerWeek';
import { canSeeRatings, getRequestRole, requireRole, stripPrivate } from '../../helpers/adminAuth';
import { isGuestSlot, ratingFor } from '../../helpers/guestSlots';
import { getGamesCollection, getPlayersCollection, getPaymentsCollection, getVotesCollection, getCommentsCollection, getFirestore } from "../../helpers/firestoreClient";

/**
 * Calculate team rating from roster
 */
function calculateTeamRating(roster) {
  if (!roster || roster.length === 0) return 0;
  const totalRating = roster.reduce((sum, player) => sum + (player.rating || 7.0), 0);
  return totalRating;
}

/**
 * Calculate win probability based on team ratings
 * Uses a simple ratio formula with 1 decimal place
 */
function calculateWinProbability(teamARating, teamBRating) {
  if (teamARating === 0 && teamBRating === 0) return 50;
  const total = teamARating + teamBRating;
  // Return with 1 decimal for more precision (e.g. 50.4% vs 49.6%)
  return parseFloat(((teamARating / total) * 100).toFixed(1));
}

/**
 * Get the game date for a given Thursday (uses Pacific Time for consistency)
 * Returns the date string in format YYYY-MM-DD
 */
function getGameDateId(date = new Date()) {
  // Convert to Pacific Time for consistency
  const pacificTime = new Date(date.toLocaleString('en-US', { timeZone: 'America/Los_Angeles' }));
  const day = pacificTime.getDay(); // 0=Sun, 4=Thu, 5=Fri
  
  // Fri/Sat/Sun -> next Thursday, Mon-Thu -> this Thursday
  let daysToThursday;
  if (day >= 5 || day === 0) {
    daysToThursday = day === 5 ? 6 : day === 6 ? 5 : 4;
  } else {
    daysToThursday = 4 - day;
  }
  
  const thursday = new Date(pacificTime);
  thursday.setDate(pacificTime.getDate() + daysToThursday);
  
  // Format as YYYY-MM-DD
  const year = thursday.getFullYear();
  const month = String(thursday.getMonth() + 1).padStart(2, '0');
  const dayOfMonth = String(thursday.getDate()).padStart(2, '0');
  return `${year}-${month}-${dayOfMonth}`;
}

// Removes per-player ratings from a game for public responses. Team totals
// and win odds stay public.
function publicGame(game) {
  if (!game || typeof game !== 'object') return game;
  const team = (t) => {
    if (!t || typeof t !== 'object') return t;
    const out = { ...t };
    if (Array.isArray(t.roster)) out.roster = t.roster.map(stripPrivate);
    if (Array.isArray(t.players)) out.players = t.players.map(stripPrivate);
    return out;
  };
  return { ...game, whiteTeam: team(game.whiteTeam), darkTeam: team(game.darkTeam) };
}

export default async function handler(req, res) {
  const role = getRequestRole(req);
  const isPrivate = canSeeRatings(role);
  try {
    if (req.method === 'GET') {
      // Get game history or specific game
      const { gameId, action } = req.query;
      
      if (action === 'current-odds') {
        // Get current game odds from payments/players
        const playersRef = getPlayersCollection();
        const paymentsRef = getPaymentsCollection();
        
        const [playersSnapshot, paymentsSnapshot] = await Promise.all([
          playersRef.get(),
          paymentsRef.where('money', '==', 7).get()
        ]);
        
        const allPlayers = playersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const allPayments = paymentsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Same week window, dedupe and 16-player cap as /api/soccernowAllPayments
        const week = getSoccerWeek();
        const { whiteTeam: whiteRoster, darkTeam: darkRoster } = buildActiveTeams(
          filterToWeek(allPayments, week),
          allPlayers
        );
        
        // Enrich with ratings from player config
        const whiteTeam = whiteRoster.map(payment => {
          const paymentName = (payment.name || '').trim().toLowerCase();
          const playerData = allPlayers.find(player => 
            (player.name || '').trim().toLowerCase() === paymentName
          );
          const rating = ratingFor(payment, playerData);
          console.log(`White: ${payment.name} -> rating: ${rating} (found: ${!!playerData})`);
          return { ...payment, rating };
        });
        
        const darkTeam = darkRoster.map(payment => {
          const paymentName = (payment.name || '').trim().toLowerCase();
          const playerData = allPlayers.find(player => 
            (player.name || '').trim().toLowerCase() === paymentName
          );
          const rating = ratingFor(payment, playerData);
          console.log(`Dark: ${payment.name} -> rating: ${rating} (found: ${!!playerData})`);
          return { ...payment, rating };
        });
        
        const whiteRating = calculateTeamRating(whiteTeam);
        const darkRating = calculateTeamRating(darkTeam);
        const whiteOdds = calculateWinProbability(whiteRating, darkRating);
        
        const darkOdds = parseFloat((100 - whiteOdds).toFixed(1));
        
        return res.status(200).json({
          whiteTeam: { 
            players: isPrivate ? whiteTeam : whiteTeam.map(stripPrivate), 
            totalRating: whiteRating,
            avgRating: whiteTeam.length > 0 ? (whiteRating / whiteTeam.length).toFixed(1) : 0,
            winProbability: whiteOdds 
          },
          darkTeam: { 
            players: isPrivate ? darkTeam : darkTeam.map(stripPrivate), 
            totalRating: darkRating,
            avgRating: darkTeam.length > 0 ? (darkRating / darkTeam.length).toFixed(1) : 0,
            winProbability: darkOdds 
          }
        });
      }
      
      if (gameId) {
        // Get specific game
        const gamesRef = getGamesCollection();
        const doc = await gamesRef.doc(gameId).get();
        
        if (!doc.exists) {
          return res.status(404).json({ message: 'Game not found' });
        }
        
        const game = { id: doc.id, ...doc.data() };
        return res.status(200).json({ game: isPrivate ? game : publicGame(game) });
      }
      
      // Get all games (history)
      const gamesRef = getGamesCollection();
      const snapshot = await gamesRef.orderBy('gameDate', 'desc').limit(20).get();
      const games = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
      
      return res.status(200).json({ games: isPrivate ? games : games.map(publicGame) });
    }
    
    else if (req.method === 'POST') {
      // Archiving / creating games is admin-only.
      if (!requireRole(req, res, ['owner', 'service'])) return;
      // Save a game to history (typically called after game ends, or manually)
      const { action } = req.query;
      
      if (action === 'archive-past-week') {
        // Archive a past week's game by specifying a target Thursday date
        const { targetDate } = req.body; // e.g., "2026-01-29"
        
        if (!targetDate) {
          return res.status(400).json({ message: 'targetDate is required (YYYY-MM-DD format)' });
        }
        
        const playersRef = getPlayersCollection();
        const paymentsRef = getPaymentsCollection();
        const gamesRef = getGamesCollection();
        
        // Check if game already exists
        const existingGame = await gamesRef.doc(targetDate).get();
        if (existingGame.exists) {
          return res.status(400).json({ message: 'Game already archived for this date', game: existingGame.data() });
        }
        
        // Soccer week (Fri 00:01 PT to Thu 23:59 PT) that ends on the target Thursday
        const { startTimestamp, endTimestamp } = getSoccerWeek(new Date(targetDate + 'T20:00:00Z'));
        const cycleStartFriday = new Date(startTimestamp);
        const cycleEndThursday = new Date(endTimestamp);
        
        console.log(`Archiving game for ${targetDate}, cycle: ${cycleStartFriday} to ${cycleEndThursday}`);
        
        const [playersSnapshot, paymentsSnapshot] = await Promise.all([
          playersRef.get(),
          paymentsRef.where('money', '==', 7).get()
        ]);
        
        const allPlayers = playersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const allPayments = paymentsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        // Filter payments to the target week cycle
        const payments = allPayments.filter((item) => {
          const itemTimestamp = parseInt(item.date, 10);
          return itemTimestamp >= startTimestamp && itemTimestamp <= endTimestamp;
        });
        
        if (payments.length === 0) {
          return res.status(400).json({ 
            message: 'No players found for this week', 
            debug: { startTimestamp, endTimestamp, totalPayments: allPayments.length }
          });
        }
        
        const uniquePayments = latestRecordPerName(payments, allPlayers);
        
        // Build rosters with ratings (using case-insensitive matching)
        const whiteRoster = uniquePayments.filter(p => p.team === 'white').map(payment => {
          const paymentName = (payment.name || '').trim().toLowerCase();
          const playerData = allPlayers.find(player => 
            (player.name || '').trim().toLowerCase() === paymentName
          );
          return {
            name: payment.name,
            rating: ratingFor(payment, playerData),
            position: playerData?.position || 'midfielder',
            goalkeeper: payment.goalkeeper || false,
            ...(isGuestSlot(payment) ? { guest: payment.slot } : {})
          };
        });
        
        const darkRoster = uniquePayments.filter(p => p.team === 'dark').map(payment => {
          const paymentName = (payment.name || '').trim().toLowerCase();
          const playerData = allPlayers.find(player => 
            (player.name || '').trim().toLowerCase() === paymentName
          );
          return {
            name: payment.name,
            rating: ratingFor(payment, playerData),
            position: playerData?.position || 'midfielder',
            goalkeeper: payment.goalkeeper || false,
            ...(isGuestSlot(payment) ? { guest: payment.slot } : {})
          };
        });
        
        const whiteRating = calculateTeamRating(whiteRoster);
        const darkRating = calculateTeamRating(darkRoster);
        const whiteOdds = calculateWinProbability(whiteRating, darkRating);
        const darkOdds = parseFloat((100 - whiteOdds).toFixed(1));
        
        const gameData = {
          gameDate: targetDate,
          archivedAt: new Date().toISOString(),
          whiteTeam: {
            roster: whiteRoster,
            totalRating: whiteRating,
            avgRating: whiteRoster.length > 0 ? (whiteRating / whiteRoster.length).toFixed(1) : 0,
            winProbability: whiteOdds
          },
          darkTeam: {
            roster: darkRoster,
            totalRating: darkRating,
            avgRating: darkRoster.length > 0 ? (darkRating / darkRoster.length).toFixed(1) : 0,
            winProbability: darkOdds
          },
          totalPlayers: uniquePayments.length
        };
        
        // Save game with date as ID
        await gamesRef.doc(targetDate).set(gameData);
        
        return res.status(200).json({ 
          message: 'Past game archived successfully', 
          game: { id: targetDate, ...gameData } 
        });
      }
      
      if (action === 'archive-current') {
        // Archive the current game
        const playersRef = getPlayersCollection();
        const paymentsRef = getPaymentsCollection();
        const gamesRef = getGamesCollection();
        
        const [playersSnapshot, paymentsSnapshot] = await Promise.all([
          playersRef.get(),
          paymentsRef.get()
        ]);
        
        const allPlayers = playersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        const payments = paymentsSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        
        if (payments.length === 0) {
          return res.status(400).json({ message: 'No players in current game to archive' });
        }
        
        // Build rosters with ratings
        const whiteRoster = payments.filter(p => p.team === 'white').map(payment => {
          const playerData = allPlayers.find(player => player.name === payment.name);
          return {
            name: payment.name,
            rating: ratingFor(payment, playerData),
            position: playerData?.position || 'midfielder',
            goalkeeper: payment.goalkeeper || false,
            ...(isGuestSlot(payment) ? { guest: payment.slot } : {})
          };
        });
        
        const darkRoster = payments.filter(p => p.team === 'dark').map(payment => {
          const playerData = allPlayers.find(player => player.name === payment.name);
          return {
            name: payment.name,
            rating: ratingFor(payment, playerData),
            position: playerData?.position || 'midfielder',
            goalkeeper: payment.goalkeeper || false,
            ...(isGuestSlot(payment) ? { guest: payment.slot } : {})
          };
        });
        
        const whiteRating = calculateTeamRating(whiteRoster);
        const darkRating = calculateTeamRating(darkRoster);
        const whiteOdds = calculateWinProbability(whiteRating, darkRating);
        const darkOdds = parseFloat((100 - whiteOdds).toFixed(1));
        
        const gameDate = getGameDateId();
        const gameData = {
          gameDate,
          archivedAt: new Date().toISOString(),
          whiteTeam: {
            roster: whiteRoster,
            totalRating: whiteRating,
            avgRating: whiteRoster.length > 0 ? (whiteRating / whiteRoster.length).toFixed(1) : 0,
            winProbability: whiteOdds
          },
          darkTeam: {
            roster: darkRoster,
            totalRating: darkRating,
            avgRating: darkRoster.length > 0 ? (darkRating / darkRoster.length).toFixed(1) : 0,
            winProbability: darkOdds
          },
          totalPlayers: payments.length
        };
        
        // Save game with date as ID
        await gamesRef.doc(gameDate).set(gameData);
        
        return res.status(200).json({ 
          message: 'Game archived successfully', 
          game: { id: gameDate, ...gameData } 
        });
      }
      
      // Manual game creation
      const { gameDate, whiteTeam, darkTeam } = req.body;
      
      if (!gameDate || !whiteTeam || !darkTeam) {
        return res.status(400).json({ message: 'Missing required fields' });
      }
      
      const gamesRef = getGamesCollection();
      
      const whiteRating = calculateTeamRating(whiteTeam.roster);
      const darkRating = calculateTeamRating(darkTeam.roster);
      const whiteOdds = calculateWinProbability(whiteRating, darkRating);
      const darkOdds = parseFloat((100 - whiteOdds).toFixed(1));
      
      const gameData = {
        gameDate,
        createdAt: new Date().toISOString(),
        whiteTeam: {
          roster: whiteTeam.roster,
          totalRating: whiteRating,
          avgRating: whiteTeam.roster.length > 0 ? (whiteRating / whiteTeam.roster.length).toFixed(1) : 0,
          winProbability: whiteOdds
        },
        darkTeam: {
          roster: darkTeam.roster,
          totalRating: darkRating,
          avgRating: darkTeam.roster.length > 0 ? (darkRating / darkTeam.roster.length).toFixed(1) : 0,
          winProbability: darkOdds
        },
        totalPlayers: whiteTeam.roster.length + darkTeam.roster.length
      };
      
      await gamesRef.doc(gameDate).set(gameData);
      
      return res.status(200).json({ message: 'Game created successfully', game: { id: gameDate, ...gameData } });
    }
    
    else if (req.method === 'PATCH') {
      const { action } = req.query;
      
      // Migration: move votes from one game ID to another
      if (action === 'migrate-votes') {
        if (!requireRole(req, res, ['owner', 'service'])) return;
        const { fromGameId, toGameId } = req.body;
        
        if (!fromGameId || !toGameId) {
          return res.status(400).json({ message: 'fromGameId and toGameId are required' });
        }
        
        const votesRef = getVotesCollection();
        
        // Get all votes for the source game
        const snapshot = await votesRef.where('gameId', '==', fromGameId).get();
        
        if (snapshot.empty) {
          return res.status(400).json({ message: `No votes found for game ${fromGameId}` });
        }
        
        const batch = getFirestore().batch();
        let migratedCount = 0;
        
        snapshot.docs.forEach(doc => {
          const vote = doc.data();
          // Create new vote with updated gameId
          const newVoteId = doc.id.replace(fromGameId, toGameId);
          const newVoteRef = votesRef.doc(newVoteId);
          
          batch.set(newVoteRef, {
            ...vote,
            gameId: toGameId,
            migratedFrom: fromGameId,
            migratedAt: new Date().toISOString()
          });
          
          // Delete old vote
          batch.delete(doc.ref);
          migratedCount++;
        });
        
        await batch.commit();
        
        return res.status(200).json({ 
          message: `Migrated ${migratedCount} votes from ${fromGameId} to ${toGameId}` 
        });
      }
      
      // Update game score
      const { gameId, whiteScore, darkScore } = req.body;
      
      if (!gameId) {
        return res.status(400).json({ message: 'gameId is required' });
      }
      
      const gamesRef = getGamesCollection();
      const gameDoc = await gamesRef.doc(gameId).get();
      
      if (!gameDoc.exists) {
        return res.status(404).json({ message: 'Game not found' });
      }
      
      await gamesRef.doc(gameId).update({
        'finalScore.white': parseInt(whiteScore) || 0,
        'finalScore.dark': parseInt(darkScore) || 0,
        'finalScore.updatedAt': new Date().toISOString()
      });
      
      return res.status(200).json({ 
        message: 'Score updated successfully',
        finalScore: { white: whiteScore, dark: darkScore }
      });
    }
    
    else if (req.method === 'DELETE') {
      if (!requireRole(req, res, ['owner', 'service'])) return;
      // Delete a game and its associated votes/comments
      const { gameId } = req.body;
      
      if (!gameId) {
        return res.status(400).json({ message: 'gameId is required' });
      }
      
      const gamesRef = getGamesCollection();
      const gameDoc = await gamesRef.doc(gameId).get();
      
      if (!gameDoc.exists) {
        return res.status(404).json({ message: 'Game not found' });
      }
      
      // Delete the game
      await gamesRef.doc(gameId).delete();
      
      // Also delete associated votes
      const votesRef = getVotesCollection();
      const votesSnapshot = await votesRef.where('gameId', '==', gameId).get();
      const voteBatch = getFirestore().batch();
      votesSnapshot.docs.forEach(doc => voteBatch.delete(doc.ref));
      if (!votesSnapshot.empty) {
        await voteBatch.commit();
      }
      
      // Also delete associated comments
      const commentsRef = getCommentsCollection();
      const commentsSnapshot = await commentsRef.where('gameId', '==', gameId).get();
      const commentBatch = getFirestore().batch();
      commentsSnapshot.docs.forEach(doc => commentBatch.delete(doc.ref));
      if (!commentsSnapshot.empty) {
        await commentBatch.commit();
      }
      
      return res.status(200).json({ 
        message: `Game ${gameId} deleted successfully`,
        deletedVotes: votesSnapshot.size,
        deletedComments: commentsSnapshot.size
      });
    }
    
    else {
      res.setHeader('Allow', ['GET', 'POST', 'PATCH', 'DELETE']);
      return res.status(405).json({ message: `Method ${req.method} not allowed` });
    }
  } catch (error) {
    console.error('Games API error:', error);
    return res.status(500).json({ 
      message: 'Internal server error', 
      error: error.message 
    });
  }
}
