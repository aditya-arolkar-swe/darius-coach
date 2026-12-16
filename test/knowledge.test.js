import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { createKnowledgeStore, entryInputSchema, knowledgeToPrompt } from "../server/knowledge.js";
import { buildSystemPrompt } from "../server/prompt.js";

const tmpFile = async () => path.join(await mkdtemp(path.join(tmpdir(), "kb-")), "nested", "knowledge.json");

test("store returns [] when the file does not exist", async () => {
  const store = createKnowledgeStore(await tmpFile());
  assert.deepEqual(await store.findAll(), []);
});

test("store creates, updates and removes entries and persists them", async () => {
  const file = await tmpFile();
  const store = createKnowledgeStore(file);

  const created = await store.create({ title: "Ward", text: "Ward raptors" });
  assert.equal(created.length, 1);
  const { id } = created[0];

  const updated = await store.update(id, { title: "Ward", text: "Ward blue" });
  assert.equal(updated[0].text, "Ward blue");
  assert.equal(updated[0].id, id);
  assert.notEqual(created[0], updated[0], "entries are replaced, not mutated");

  assert.deepEqual(JSON.parse(await readFile(file, "utf8")), updated);
  assert.deepEqual(await store.remove(id), []);
});

test("store rejects unknown ids, malformed files and serializes concurrent writes", async () => {
  const file = await tmpFile();
  const store = createKnowledgeStore(file);
  await assert.rejects(store.update("nope", { title: "a", text: "b" }), { status: 404 });
  await assert.rejects(store.remove("nope"), { status: 404 });

  await Promise.all([1, 2, 3].map((n) => store.create({ title: `t${n}`, text: "x" })));
  assert.equal((await store.findAll()).length, 3);

  await writeFile(file, JSON.stringify([{ bad: true }]));
  await assert.rejects(store.findAll(), { status: 500 });
});

test("entry schema trims and enforces limits", () => {
  assert.equal(entryInputSchema.safeParse({ title: "  ", text: "x" }).success, false);
  assert.equal(entryInputSchema.safeParse({ title: "a", text: "x".repeat(2000) }).success, false);
  assert.deepEqual(entryInputSchema.parse({ title: " a ", text: " b " }), { title: "a", text: "b" });
});

test("playbook is formatted into the system prompt only when present", () => {
  const playbook = knowledgeToPrompt([{ id: "1", title: "Youmuu's core", text: "Prefer Youmuu's." }]);
  assert.equal(playbook, "1. Youmuu's core: Prefer Youmuu's.");
  assert.equal(knowledgeToPrompt([]), "");

  const withKb = buildSystemPrompt({ opponent: "Garen", role: "top", dariusText: "", opponentText: "", playbook });
  assert.match(withKb, /<player_playbook>\n1\. Youmuu's core: Prefer Youmuu's\.\n<\/player_playbook>/);
  assert.match(withKb, /the player's playbook item preferences/);

  const without = buildSystemPrompt({ opponent: "Garen", role: "top", dariusText: "", opponentText: "" });
  assert.doesNotMatch(without, /player_playbook/);
});

test("guide is the main strategy reference, with the playbook taking precedence", () => {
  const guide = "Stridebreaker: I run in most cases when running Conqueror.";
  const both = buildSystemPrompt({ opponent: "Garen", role: "top", dariusText: "", opponentText: "", guide, playbook: "1. Youmuu's core" });
  assert.match(both, /<darius_guide>\nStridebreaker: I run in most cases when running Conqueror\.\n<\/darius_guide>/);
  assert.match(both, /Apply its reasoning to Garen/);
  assert.match(both, /follow the playbook/);
  assert.match(both, /Follow the guide's itemization rules for this draft type and the player's playbook item preferences\./);
  assert.ok(both.indexOf("<darius_guide>") < both.indexOf("<player_playbook>"));

  const guideOnly = buildSystemPrompt({ opponent: "Garen", role: "top", dariusText: "", opponentText: "", guide });
  assert.doesNotMatch(guideOnly, /follow the playbook/);

  const none = buildSystemPrompt({ opponent: "Garen", role: "top", dariusText: "", opponentText: "" });
  assert.doesNotMatch(none, /darius_guide/);
});

test("the opponent's matchup notes sit after the guide, with build tip and guide wording updated", () => {
  const base = { opponent: "Garen", role: "top", dariusText: "", opponentText: "", guide: "ITEMS" };
  const withNotes = buildSystemPrompt({ ...base, matchup: "Difficulty: EASY\n\nOption 1\nRunes: Conqueror" });
  assert.match(withNotes, /<matchup_notes champion="Garen">\nDifficulty: EASY\n\nOption 1\nRunes: Conqueror\n<\/matchup_notes>/);
  assert.match(withNotes, /SS and "storm rush" = the Stormraider's Surge keystone/);
  assert.match(withNotes, /notes for Garen from its per-matchup spreadsheet are included below/);
  assert.match(withNotes, /itemization rules for this draft type, the matchup notes\./);
  assert.ok(withNotes.indexOf("<darius_guide>") < withNotes.indexOf("<matchup_notes"));

  const without = buildSystemPrompt(base);
  assert.doesNotMatch(without, /matchup_notes/);
  assert.match(without, /spreadsheet has no notes for Garen/);
});

test("Raider answers the first message in five sections using both teams", () => {
  const prompt = buildSystemPrompt({ opponent: "Garen", role: "top", dariusText: "", opponentText: "" });
  assert.match(prompt, /^You are Raider, a Challenger Darius player and the player's personal coach/);
  assert.match(prompt, /lists the player's team and the enemy team/);
  assert.match(prompt, /lane opponent is Garen/);
  assert.match(prompt, /If a team is missing or blank, don't guess its picks/);
  for (const heading of ["Runes", "Build", "Lane", "Mid game", "Late game"]) {
    assert.match(prompt, new RegExp(`\\*\\*${heading}\\*\\*`));
  }
  assert.match(prompt, /only the exact rune page name/);
  assert.match(prompt, /only a numbered list of item names in build order/);
  assert.doesNotMatch(prompt, /exactly 3/);
  assert.doesNotMatch(prompt, /Follow the guide/, "no guide -> no guide rule");
});
