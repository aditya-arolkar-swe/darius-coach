import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { parseCsv } from "../server/csv.js";
import { findMatchup, loadMatchup, matchupToPrompt, parseMatchups } from "../server/matchups.js";

const SHEET = [
  "d,,,,,",
  ",RUNES,Matchup Information,Summoners,Items,Difficulity",
  "Aatrox,,NEXT UPDATE COMING SOON,,,SKILL",
  ',"Conqueror, Triumph","Zone him lvl 1, ""respect"" Q",FLASH + GHOST ,Dblade,SKILL',
  ",,,,,",
  'ž,"SS, Nimbus Cloak","No zoning lvl 1",FLASH + IGNITE ,"DBlade\nthen Yommu",SKILL',
  "Camile,,,,,EASY",
  ",Conqueror,Free lane,FLASH + GHOST,Dshield,EASY",
  ",SS,,FLASH + IGNITE,Dblade,EASY",
  ",Rune only,,,,EASY",
  "Zed,,,,,SKILL",
].join("\n");

test("parseCsv handles quotes, escaped quotes, commas and newlines inside cells", () => {
  assert.deepEqual(parseCsv('a,"b, c","say ""hi""\nnext"\r\nx,,z'), [
    ["a", "b, c", 'say "hi"\nnext'],
    ["x", "", "z"],
  ]);
  assert.deepEqual(parseCsv(""), []);
});

test("parseMatchups groups each champion's rune variants and skips notes and stray cells", () => {
  const list = parseMatchups(SHEET);
  assert.deepEqual(list.map((m) => m.name), ["Aatrox", "Camile", "Zed"]);
  const [aatrox, , zed] = list;
  assert.equal(aatrox.difficulty, "SKILL");
  assert.equal(aatrox.variants.length, 2);
  assert.deepEqual(aatrox.variants[0], {
    runes: "Conqueror, Triumph",
    plan: 'Zone him lvl 1, "respect" Q',
    summoners: "FLASH + GHOST",
    items: "Dblade",
  });
  assert.equal(aatrox.variants[1].items, "DBlade\nthen Yommu");
  assert.equal(list[1].variants.length, 2, "an option with items but no plan is kept; runes alone are not");
  assert.equal(zed.variants.length, 0);
});

test("findMatchup tolerates the sheet's spelling and punctuation differences", () => {
  const list = parseMatchups(`${SHEET}\nDr Mundo,,,,,SKILL\n,X,Y,Z,W,SKILL\nMorderkaizer,,,,,SKILL\n,X,Y,Z,W,SKILL`);
  assert.equal(findMatchup(list, "Camille")?.name, "Camile");
  assert.equal(findMatchup(list, "Dr. Mundo")?.name, "Dr Mundo");
  assert.equal(findMatchup(list, "Mordekaiser")?.name, "Morderkaizer");
  assert.equal(findMatchup(list, "aatrox")?.name, "Aatrox");
  assert.equal(findMatchup(list, "Teemo"), null);
  assert.equal(findMatchup(list, "Zed"), null, "a champion with no notes counts as missing");
  assert.equal(findMatchup(list, "Zac"), null, "short names need an exact match (Zac is not Zed)");
  assert.equal(findMatchup(list, "Camilla"), null, "two typos are too many for a 7-letter name");
});

test("matchupToPrompt labels every variant; empty for no matchup", () => {
  const [aatrox] = parseMatchups(SHEET);
  const text = matchupToPrompt(aatrox);
  assert.match(text, /Difficulty: SKILL/);
  assert.match(text, /Option 1\nRunes: Conqueror, Triumph\nSummoners: FLASH \+ GHOST\nItems: Dblade\nHow to play: Zone him/);
  assert.match(text, /Option 2\nRunes: SS, Nimbus Cloak/);
  assert.equal(matchupToPrompt(null), "");
});

test("loadMatchup reads the sheet file, and returns null when it's missing", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "dc-matchups-"));
  try {
    const file = path.join(dir, "sheet.csv");
    await writeFile(file, SHEET);
    assert.equal((await loadMatchup("Camille", file))?.name, "Camile");
    assert.equal(await loadMatchup("Camille", path.join(dir, "missing.csv")), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
