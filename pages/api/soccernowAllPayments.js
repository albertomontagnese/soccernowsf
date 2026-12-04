import { getSoccerWeek, filterToWeek, latestRecordPerName, buildActiveTeams, getQueueTimestamp } from '../../helpers/soccerWeek';
import { canSeeRatings, getRequestRole, stripPrivate } from "../../helpers/adminAuth";
import { isGuestSlot, ratingFor } from '../../helpers/guestSlots';
import { getPaymentsCollection, getGamesCollection, getPlayersCollection } from "../../helpers/firestoreClient";

// Check if running in production (Vercel) or development
const isProduction = process.env.VERCEL || process.env.NODE_ENV === 'production';

/**
 * Auto-archive previous week's game if not already archived
 * This runs lazily on the first request of a new cycle
 */
async function autoArchivePreviousGame(todayInPT, allPayments) {
  const currentDayOfWeek = todayInPT.getDay();
  
  // Only attempt auto-archive on Fri/Sat/Sun (start of new cycle)
  // This gives a window to catch the archive on first visits after game day
  if (currentDayOfWeek !== 5 && currentDayOfWeek !== 6 && currentDayOfWeek !== 0) {
    return null; // Not in archive window
  }
  
  try {
    // Calculate previous Thursday's date
    let daysSincePrevThursday;
    if (currentDayOfWeek === 5) daysSincePrevThursday = 1; // Friday -> 1 day ago
    else if (currentDayOfWeek === 6) daysSincePrevThursday = 2; // Saturday -> 2 days ago
    else daysSincePrevThursday = 3; // Sunday -> 3 days ago
    
    const prevThursday = new Date(todayInPT);
    prevThursday.setDate(todayInPT.getDate() - daysSincePrevThursday);
    const prevThursdayId = prevThursday.toISOString().split('T')[0];
    
    // Check if game already archived
    const gamesRef = getGamesCollection();
    const existingGame = await gamesRef.doc(prevThursdayId).get();
    
    if (existingGame.exists) {
      console.log(`✅ Game ${prevThursdayId} already archived`);
      return null; // Already archived
    }
    
    console.log(`📦 Auto-archiving game for ${prevThursdayId}...`);
    
    // Previous cycle = the soccer week that ended just before the current one started
    const prevWeek = getSoccerWeek(new Date(getSoccerWeek().startTimestamp - 1));
    const prevCyclePayments = filterToWeek(allPayments, prevWeek);
    
    if (prevCyclePayments.length < 4) {
      console.log(`⚠️ Only ${prevCyclePayments.length} players found for ${prevThursdayId}, skipping auto-archive`);
      return null; // Not enough players to archive
    }
    
    // Get player ratings
    const playersRef = getPlayersCollection();
    const playersSnapshot = await playersRef.get();
    const allPlayers = playersSnapshot.docs.map(doc => ({ id: doc.id, ...doc.data() }));

    const uniquePayments = latestRecordPerName(prevCyclePayments, allPlayers);
    
    // Build rosters with ratings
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
    
    // Calculate ratings and odds
    const whiteRating = whiteRoster.reduce((sum, p) => sum + (p.rating || 7.0), 0);
    const darkRating = darkRoster.reduce((sum, p) => sum + (p.rating || 7.0), 0);
    const total = whiteRating + darkRating;
    const whiteOdds = total > 0 ? parseFloat(((whiteRating / total) * 100).toFixed(1)) : 50;
    const darkOdds = parseFloat((100 - whiteOdds).toFixed(1));
    
    const gameData = {
      gameDate: prevThursdayId,
      archivedAt: new Date().toISOString(),
      autoArchived: true, // Mark as auto-archived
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
    
    await gamesRef.doc(prevThursdayId).set(gameData);
    console.log(`✅ Auto-archived game ${prevThursdayId} with ${uniquePayments.length} players`);
    
    return { id: prevThursdayId, ...gameData };
  } catch (error) {
    console.error('❌ Auto-archive failed:', error.message);
    return null; // Don't break the main request if archive fails
  }
}

export default async function user(req, res) {
  const role = getRequestRole(req);
  try {
    // Debug mode - return all payments without date filtering
    const { debug } = req.query;
    
    // Calculate the soccer week cycle: Friday 00:01 PST to Thursday 23:59 PST
    // Game is Thursday 7pm PST (19:00), cycle ends Thursday 23:59 PST  
    // New cycle starts Friday 00:01 PST
    
    // Shared cycle window (Friday 00:01 PT to Thursday 23:59 PT, PST/PDT aware)
    const week = getSoccerWeek();
    const { todayInPT, thursdayPT, startTimestamp, endTimestamp } = week;
    console.log(`Server time: ${new Date().toISOString()}, PT day of week: ${week.dayOfWeek}`);

    // For debug display
    const cycleStartFriday = new Date(startTimestamp);
    const cycleEndThursday = new Date(endTimestamp);

    console.log(`Soccer week cycle: ${cycleStartFriday.toISOString()} to ${cycleEndThursday.toISOString()} (UTC)`);

    // Now do Firestore querying
    let dynamoData;
    
    // Try Firestore first, fall back to mock data if connection fails
    try {
      const paymentsRef = getPaymentsCollection();
      console.log('Attempting to connect to Firestore...');
      
      // Query for $7 payments (soccer game fee)
      const snapshot = await paymentsRef.where('money', '==', 7).get();
      
      dynamoData = {
        Items: snapshot.docs.map(doc => ({
          id: doc.id,
          ...doc.data()
        }))
      };
      
      console.log(`✅ Successfully retrieved ${dynamoData.Items?.length || 0} items from Firestore`);
      
      // Log first few items to debug
      if (dynamoData.Items?.length > 0) {
        console.log('First 3 records:');
        dynamoData.Items.slice(0, 3).forEach((item, i) => {
          console.log(`${i+1}. ${item.name} - ${new Date(parseInt(item.date)).toLocaleString()} - $${item.money}`);
        });
      }
      
      // Auto-archive previous game if needed (lazy archive on first request of new cycle)
      await autoArchivePreviousGame(todayInPT, dynamoData.Items);
      
    } catch (dbError) {
      console.error('❌ Firestore connection failed:', dbError.message);
      console.log('📝 Using mock data - check environment for correct Google credentials');
      dynamoData = {
        Items: getMockPaymentData()
      };
    }

    // Filter by the soccer week cycle (Friday 00:01 to Thursday 23:59)
    // Skip filtering if debug=true (for troubleshooting)
    const filteredData = debug === 'true' 
      ? dynamoData.Items 
      : dynamoData.Items.filter((item) => {
          const itemTimestamp = parseInt(item.date, 10);
          return itemTimestamp >= startTimestamp && itemTimestamp <= endTimestamp;
        });
    
    console.log(`📊 Debug - Total DB items: ${dynamoData.Items.length}, after date filter: ${filteredData.length}`);
    console.log(`📅 Current cycle: ${new Date(startTimestamp).toLocaleString()} to ${new Date(endTimestamp).toLocaleString()}`);
    
    // Log a few recent payments to debug
    const recentPayments = dynamoData.Items
      .sort((a, b) => parseInt(b.date) - parseInt(a.date))
      .slice(0, 5);
    console.log('Recent payments:');
    recentPayments.forEach((item, i) => {
      const itemTime = parseInt(item.date);
      const inCycle = itemTime >= startTimestamp && itemTime <= endTimestamp;
      console.log(`${i+1}. ${item.name} - ${new Date(itemTime).toLocaleString()} - In cycle: ${inCycle}`);
    });

    // Players (name + Venmo name) let a payment and a poll entry for the same
    // person merge even when they're spelled differently.
    let weekPlayers = [];
    try {
      const snap = await getPlayersCollection().get();
      weekPlayers = snap.docs.map(doc => doc.data());
    } catch (e) {
      console.warn('Could not load players for name matching:', e.message);
    }

    const { merged: mergedData, whiteTeam, darkTeam, manuallyWaitlisted, autoWaitlist } =
      buildActiveTeams(filteredData, weekPlayers);
    let waitlist;

    waitlist = [...manuallyWaitlisted, ...autoWaitlist];
    waitlist.sort((a, b) => getQueueTimestamp(a) - getQueueTimestamp(b));

    // Read-only theoretical waitlist:
    // if >16 paid players are "in", overflow paid players are queued by payment time.

    // Guests (outside keepers/extras) don't take a paid spot in the queue.
    const paidQueue = mergedData
      .filter((item) => item.paid && !isGuestSlot(item))
      .sort((a, b) => getQueueTimestamp(a) - getQueueTimestamp(b));

    const theoreticalWaitlist =
      paidQueue.length > 16
        ? paidQueue.slice(16).map((item, idx) => ({
            ...item,
            theoreticalWaitlistOrder: idx + 1,
            theoreticalQueueTimestamp: getQueueTimestamp(item),
          }))
        : [];

    const theoreticalWaitlistIds = new Set(
      theoreticalWaitlist.map((item) => item.id || item.name)
    );

    // Late payers still "in" (not on waitlist), reverse order = latest first.
    const latePayersNotWaitlist = paidQueue
      .filter((item) => !theoreticalWaitlistIds.has(item.id || item.name))
      .sort((a, b) => getQueueTimestamp(b) - getQueueTimestamp(a))
      .map((item, idx) => ({
        ...item,
        latePayerOrder: idx + 1,
        latePayerTimestamp: getQueueTimestamp(item),
      }));

    // Include all players that passed date filter for debugging
    const allFilteredNames = filteredData.map(p => p.name);
    
    // Player ratings are private: only the owner login and the bot get them.
    const pub = (list) => (canSeeRatings(role) ? list : (list || []).map(stripPrivate));
    res.status(200).json({
      message: "Data filtered successfully",
      data: pub(mergedData),
      whiteTeam: pub(whiteTeam),
      darkTeam: pub(darkTeam),
      waitlist: pub(waitlist),
      theoreticalWaitlist: pub(theoreticalWaitlist),
      latePayersNotWaitlist: pub(latePayersNotWaitlist),
      debug: {
        todayInPT: todayInPT.toString(),
        thursdayGameDate: thursdayPT.toString(),
        soccerWeekStart: cycleStartFriday.toISOString(),
        soccerWeekEnd: cycleEndThursday.toISOString(),
        totalFromDB: dynamoData.Items.length,
        afterDateFilter: filteredData.length,
        finalPlayerCount: mergedData.length,
        paidQueueCount: paidQueue.length,
        whiteTeamCount: whiteTeam.length,
        darkTeamCount: darkTeam.length,
        waitlistCount: waitlist.length,
        theoreticalWaitlistCount: theoreticalWaitlist.length,
        latePayersNotWaitlistCount: latePayersNotWaitlist.length,
        allFilteredNames: allFilteredNames
      }
    });
  } catch (error) {
    console.error("API Error details:", error);
    console.error("Error stack:", error.stack);
    res.status(500).json({
      message: "Internal server error",
      error: error.message || "Unknown error",
      data: [],
    });
  }
}

// Mock payment data for development
function getMockPaymentData() {
  const now = new Date().getTime();
  const oneDayAgo = now - (24 * 60 * 60 * 1000);
  const twoDaysAgo = now - (2 * 24 * 60 * 60 * 1000);
  
  return [
    {
      id: now,
      name: "Alberto Monta",
      money: 7,
      date: now.toString(),
      team: "white",
      paid: true
    },
    {
      id: oneDayAgo,
      name: "Gavin Jay", 
      money: 7,
      date: oneDayAgo.toString(),
      team: "white",
      paid: false
    },
    {
      id: twoDaysAgo,
      name: "Andrea Ciccardi",
      money: 7,
      date: twoDaysAgo.toString(),
      team: "dark",
      paid: true
    },
    {
      id: oneDayAgo - 1000,
      name: "Gabe",
      money: 7,
      date: oneDayAgo.toString(),
      team: "dark",
      paid: true
    },
    {
      id: now - 1000,
      name: "Marco Rossi",
      money: 7,
      date: now.toString(),
      team: "white",
      paid: false
    },
    {
      id: twoDaysAgo - 1000,
      name: "Luca Bianchi",
      money: 7,
      date: twoDaysAgo.toString(),
      team: "dark",
      paid: true
    }
  ];
}
