import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { loadGuide } from "../server/guide.js";

test("loadGuide reads and trims the guide, and returns '' when it's missing", async () => {
  const dir = await mkdtemp(path.join(tmpdir(), "dc-guide-"));
  try {
    const file = path.join(dir, "guide.md");
    await writeFile(file, "\n  ITEMIZATION SECTION\n\n");
    assert.equal(await loadGuide(file), "ITEMIZATION SECTION");
    assert.equal(await loadGuide(path.join(dir, "missing.md")), "");
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
