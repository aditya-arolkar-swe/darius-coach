import { readFile } from "node:fs/promises";
import { GUIDE_FILE } from "./config.js";
import { logError } from "./log.js";

/**
 * Reads the private Darius guide (gitignored, so it never reaches the public repo).
 * Read on every chat so edits apply without a restart. Missing file -> "" (coach works without it).
 */
export async function loadGuide(file = GUIDE_FILE) {
  try {
    return (await readFile(file, "utf8")).trim();
  } catch (err) {
    if (err.code !== "ENOENT") logError(`guide read ${file}`, err);
    return "";
  }
}
