/** Renders the matchup sheet's notes (Raider's recommendations) in the left advice panel. */
const FIELDS = Object.freeze([
  ["runes", "Runes"],
  ["summoners", "Summoners"],
  ["items", "Items"],
  ["plan", "How to play"],
]);

const el = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? "" });

function renderOption(variant, index) {
  const section = el("section", "notes-option");
  section.append(el("h4", "", `Option ${index + 1}`));
  const list = el("dl", "notes-fields");
  for (const [key, label] of FIELDS) {
    if (!variant[key]) continue;
    list.append(el("dt", "", label), el("dd", "", variant[key]));
  }
  section.append(list);
  return section;
}

/** Fills `card` with the notes; sheet text is untrusted, so only textContent is used. */
export function renderMatchupNotes(card, champion, matchup) {
  const title = el("h3", "", `Raider's advice: Darius vs ${champion}`);
  if (!matchup) {
    card.replaceChildren(title, el("p", "notes-empty", `The matchup sheet has no notes for ${champion}.`));
    return;
  }
  const level = matchup.difficulty.toLowerCase();
  const difficulty = el("span", `notes-difficulty ${level}`, matchup.difficulty);
  title.append(" ", difficulty);
  card.classList.add(`difficulty-${level}`); // tints the whole card: easy / skill / hard
  card.replaceChildren(title, ...matchup.variants.map(renderOption));
}

/** Loads the notes for `champion` into `container`; ignores the result if the pick changed. */
export async function showMatchupNotes({ container, champion, isCurrent }) {
  const card = el("div", "advice-card", `Loading Raider's advice for ${champion}…`);
  container.replaceChildren(card);
  try {
    const res = await fetch(`/api/matchup/${encodeURIComponent(champion)}`);
    const body = await res.json().catch(() => ({}));
    if (!body.success) throw new Error(body.error ?? `HTTP ${res.status}`);
    if (isCurrent()) renderMatchupNotes(card, champion, body.data.matchup);
  } catch (err) {
    if (!isCurrent()) return;
    card.classList.add("error");
    card.textContent = `Couldn't load Raider's advice: ${err.message}`;
  }
}
