import { readFile } from "node:fs/promises";
import { MATCHUPS_FILE } from "./config.js";
import { parseCsv } from "./csv.js";
import { logError } from "./log.js";

/** Sheet spellings can differ from Data Dragon names (e.g. "Camile", "Morderkaizer"). */
const MAX_NAME_DISTANCE = 2;

const clean = (value = "") => value.replace(/[ \t]+$/gm, "").trim();
const normalizeName = (name) => name.toLowerCase().replace(/[^a-z]/g, "");

/**
 * Turns the matchup spreadsheet (columns: name, runes, matchup info, summoners,
 * items, difficulty) into [{ name, difficulty, variants: [{ runes, plan, summoners, items }] }].
 * A champion row has a name and no runes; the rows under it are its rune options
 * (a rune row needs a plan or items; some options in the sheet only list items).
 */
export function parseMatchups(csvText) {
  const matchups = [];
  for (const cells of parseCsv(csvText)) {
    const [name, runes, plan, summoners, items, difficulty] = cells.map(clean);
    if (name && !runes && difficulty) {
      matchups.push({ name, difficulty, variants: [] });
    } else if (runes && (plan || items) && matchups.length > 0) {
      const current = matchups[matchups.length - 1];
      matchups[matchups.length - 1] = {
        ...current,
        variants: [...current.variants, { runes, plan, summoners, items }],
      };
    }
  }
  return matchups;
}

function editDistance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) {
      next[j] = Math.min(prev[j] + 1, next[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    }
    prev = next;
  }
  return prev[b.length];
}

/** Typos allowed for a name: none for short names (Zed vs Zac), more for long ones. */
function allowedTypos(length) {
  if (length < 5) return 0;
  return length < 8 ? 1 : MAX_NAME_DISTANCE;
}

/**
 * The sheet entry for a champion, or null when it has no notes. An exact name
 * (ignoring case and punctuation) wins, even if that row is empty; otherwise the
 * closest spelling within a few typos, for sheet misspellings like "Camile".
 */
export function findMatchup(matchups, championName) {
  const target = normalizeName(championName);
  const withNotes = (matchup) => (matchup && matchup.variants.length > 0 ? matchup : null);
  const exact = matchups.find((m) => normalizeName(m.name) === target);
  if (exact) return withNotes(exact);

  const ranked = matchups
    .map((matchup) => ({ matchup, distance: editDistance(normalizeName(matchup.name), target) }))
    .filter(({ distance }) => distance <= allowedTypos(target.length))
    .sort((a, b) => a.distance - b.distance);
  return withNotes(ranked[0]?.matchup);
}

/** The matchup notes as plain text for the system prompt; "" when there are none. */
export function matchupToPrompt(matchup) {
  if (!matchup) return "";
  const options = matchup.variants.map((v, i) => {
    const fields = [
      ["Runes", v.runes],
      ["Summoners", v.summoners],
      ["Items", v.items],
      ["How to play", v.plan],
    ];
    const lines = fields.filter(([, value]) => value).map(([label, value]) => `${label}: ${value}`);
    return [`Option ${i + 1}`, ...lines].join("\n");
  });
  return [`Difficulty: ${matchup.difficulty}`, ...options].join("\n\n");
}

/**
 * Reads the private matchup sheet (gitignored) and returns the entry for one
 * champion. Read on every chat so a re-exported sheet applies without a restart.
 */
export async function loadMatchup(championName, file = MATCHUPS_FILE) {
  try {
    return findMatchup(parseMatchups(await readFile(file, "utf8")), championName);
  } catch (err) {
    if (err.code !== "ENOENT") logError(`matchups read ${file}`, err);
    return null;
  }
}
