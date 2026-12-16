import { fileURLToPath } from "node:url";

export const PORT = Number(process.env.PORT) || 3000;

export const WIKI_BASE = "https://wiki.leagueoflegends.com";
export const WIKI_API = `${WIKI_BASE}/en-us/api.php`;
export const DDRAGON_BASE = "https://ddragon.leagueoflegends.com";
export const USER_AGENT = "DariusCoach/1.0 (personal matchup helper)";

export const MODEL = process.env.CLAUDE_MODEL || "claude-opus-5-5";
export const EFFORT = process.env.CLAUDE_EFFORT || "medium";
export const MAX_OUTPUT_TOKENS = 16000;
/** Suggested follow-up questions are a quick side task, so they run at low effort. */
export const SUGGESTION_EFFORT = "low";

/** Where fetched wiki data is saved so each champion is only downloaded once per patch. */
export const CACHE_DIR = process.env.CACHE_DIR || fileURLToPath(new URL("../data/cache", import.meta.url));

/** A top player's Darius guide, used as the coach's main strategy reference. Private: gitignored. */
export const GUIDE_FILE = process.env.DARIUS_GUIDE_FILE || fileURLToPath(new URL("../data/darius-guide.md", import.meta.url));

/** The same player's per-matchup spreadsheet, exported as CSV. Private: gitignored. */
export const MATCHUPS_FILE =
  process.env.DARIUS_MATCHUPS_FILE || fileURLToPath(new URL("../data/darius-matchups.csv", import.meta.url));

export const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
export const FETCH_TIMEOUT_MS = 15000;

export const LIMITS = Object.freeze({
  maxMessages: 40,
  maxMessageChars: 4000,
});

export const ROLES = Object.freeze(["top", "jungle"]);
