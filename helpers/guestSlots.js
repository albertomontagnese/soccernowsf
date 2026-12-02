// Guest slots: people from outside the WhatsApp group who play this week.
//
// The weekly poll has three extra options (GK 1, GK 2, Extra). A vote on one
// of them, or the "Add guest" buttons on /soccernowEdit, creates a payment
// record that carries `slot`. Those records count toward the 8v8 roster like
// anyone else, but:
//   - they never get auto-bumped to the waitlist,
//   - they don't create a player profile,
//   - their (private) rating defaults to 8.5 for a keeper and 6 for an extra.
//
// Ratings stay private: they are only used for the odds math and shown on
// /playerConfig, never on the public pages.

export const DEFAULT_PLAYER_RATING = 7.0;

export const GUEST_SLOTS = {
  gk1: { key: "gk1", label: "Guest GK 1", short: "GK 1", icon: "🧤", goalkeeper: true, rating: 8.5 },
  gk2: { key: "gk2", label: "Guest GK 2", short: "GK 2", icon: "🧤", goalkeeper: true, rating: 8.5 },
  extra: { key: "extra", label: "Guest extra", short: "Extra", icon: "➕", goalkeeper: false, rating: 6.0 },
};

export function isGuestSlot(record) {
  return Boolean(record && typeof record.slot === "string" && GUEST_SLOTS[record.slot]);
}

export function guestSlotInfo(record) {
  return isGuestSlot(record) ? GUEST_SLOTS[record.slot] : null;
}

// Private rating used for team balance / odds. Guests use the slot default;
// everyone else uses their admin rating from the players collection.
export function ratingFor(record, playerData) {
  if (isGuestSlot(record)) {
    const override = Number(record.guestRating);
    return Number.isFinite(override) && override > 0 ? override : GUEST_SLOTS[record.slot].rating;
  }
  return playerData?.rating || DEFAULT_PLAYER_RATING;
}

// Name for a new guest record. Keepers are "Guest GK 1" / "Guest GK 2";
// extras are numbered "Guest extra 1", "Guest extra 2", ... so several can
// play in the same week without colliding (records are de-duplicated by name).
export function nextGuestName(slot, existingRecords = []) {
  const info = GUEST_SLOTS[slot];
  if (!info) throw new Error(`Unknown guest slot: ${slot}`);
  const taken = new Set(existingRecords.map((r) => (r?.name || "").trim().toLowerCase()));
  if (slot !== "extra") return info.label;
  for (let i = 1; i < 50; i += 1) {
    const candidate = `${info.label} ${i}`;
    if (!taken.has(candidate.toLowerCase())) return candidate;
  }
  return `${info.label} ${Date.now()}`;
}

// Which side a new guest should join: a keeper goes to the side without a
// keeper; an extra goes to the smaller side. Ties go to white.
export function pickGuestTeam(slot, whiteTeam = [], darkTeam = []) {
  if (GUEST_SLOTS[slot]?.goalkeeper) {
    const whiteHasGk = whiteTeam.some((p) => p.goalkeeper);
    const darkHasGk = darkTeam.some((p) => p.goalkeeper);
    if (whiteHasGk && !darkHasGk) return "dark";
    if (darkHasGk && !whiteHasGk) return "white";
  }
  return whiteTeam.length <= darkTeam.length ? "white" : "dark";
}
