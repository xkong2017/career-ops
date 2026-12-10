#!/usr/bin/env node
/**
 * coding-format.mjs — Coding-screen format lookup (#feature: interview format)
 *
 * Answers, for one company or one tracker opening: will this loop ask a coding
 * question, is it LeetCode-style / practical / AI-assisted, and may an AI
 * assistant be used in that round?
 *
 * Data lives in `data/interview-formats.tsv` (user layer, hand-editable, one
 * row per ROUND — not per company, because format and AI policy vary by round
 * within a single loop: Anthropic forbids AI in its CodeSignal OA and live
 * coding, yet its 2026 AI-assisted round expects the Claude Code CLI).
 *
 * The file is evidence, not truth: every row carries a confidence and a quoted
 * source, and a recruiter's stated loop outranks all of it. This script never
 * invents a row; a company with no evidence prints as unknown.
 *
 * Usage:
 *   node coding-format.mjs --company Anthropic
 *   node coding-format.mjs --id 31           (tracker # → company → rounds)
 *   node coding-format.mjs --company Stripe --json
 *   node coding-format.mjs --all             (one line per company)
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const HERE = path.dirname(fileURLToPath(import.meta.url));
const DATA_FILE = path.join(HERE, "data", "interview-formats.tsv");
const TRACKER = path.join(HERE, "data", "applications.md");

const COLUMNS = ["company", "round", "stage", "coding", "format", "tool", "ai_policy", "evidence", "source", "confidence", "captured"];

function readRows() {
  if (!fs.existsSync(DATA_FILE)) return [];
  return fs
    .readFileSync(DATA_FILE, "utf8")
    .split("\n")
    .filter((line) => line.trim() && !line.startsWith("#"))
    .map((line) => {
      const cells = line.split("\t");
      const row = {};
      COLUMNS.forEach((key, i) => (row[key] = (cells[i] || "").trim()));
      return row;
    })
    .filter((row) => row.company);
}

function parseArgs(argv) {
  const out = { company: null, id: null, all: false, json: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") out.json = true;
    else if (a === "--all") out.all = true;
    else if (a === "--company") out.company = argv[++i] || null;
    else if (a === "--id") out.id = argv[++i] || null;
    else if (a === "--help" || a === "-h") out.help = true;
  }
  return out;
}

/** Tracker row → company name, so `--id 31` works without the user repeating it. */
function companyForTrackerId(id) {
  if (!fs.existsSync(TRACKER)) return null;
  for (const line of fs.readFileSync(TRACKER, "utf8").split("\n")) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").map((c) => c.trim());
    // Layout is `| # | Date | Company | Role | Score | Status | PDF | Report | Notes |`,
    // so the company is index 3 (index 2 is the date — reading it silently
    // resolved `--id 31` to "2026-11-25" and matched nothing).
    if (cells[1] !== String(id)) continue;
    return cells[3] || null;
  }
  return null;
}

const KEY = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();

function rowsFor(company, all) {
  const want = KEY(company);
  return all.filter((row) => {
    const have = KEY(row.company);
    return have === want || have.startsWith(want) || want.startsWith(have);
  });
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.company && !args.id && !args.all)) {
    console.log("Usage: node coding-format.mjs --company <name> | --id <tracker#> | --all [--json]");
    return;
  }
  const all = readRows();
  if (args.all) {
    const seen = new Map();
    for (const row of all) {
      const entry = seen.get(row.company) || { company: row.company, rounds: 0, ai: new Set(), formats: new Set() };
      entry.rounds++;
      entry.ai.add(row.ai_policy);
      entry.formats.add(row.format);
      seen.set(row.company, entry);
    }
    if (args.json) {
      console.log(JSON.stringify([...seen.values()].map((e) => ({ ...e, ai: [...e.ai], formats: [...e.formats] })), null, 2));
      return;
    }
    for (const e of [...seen.values()].sort((a, b) => a.company.localeCompare(b.company))) {
      console.log(`${e.company.padEnd(14)} ${String(e.rounds).padStart(2)} rounds · ${[...e.formats].join(", ")} · AI: ${[...e.ai].join(", ")}`);
    }
    return;
  }
  const company = args.company || companyForTrackerId(args.id);
  if (!company) {
    console.log(`No tracker row ${args.id}, and no --company given.`);
    process.exitCode = 1;
    return;
  }
  const rows = rowsFor(company, all);
  if (args.json) {
    console.log(JSON.stringify({ company, found: rows.length, rounds: rows }, null, 2));
    return;
  }
  console.log(`\nCODING SCREEN — ${company}\n`);
  if (!rows.length) {
    console.log("  No evidence on file. Do not assume either way: ask the recruiter which rounds include coding");
    console.log("  and whether an AI assistant is allowed, required, or forbidden in each.\n");
    return;
  }
  for (const row of rows) {
    console.log(`  ${row.round}  [${row.stage}]`);
    console.log(`    format:      ${row.format}${row.tool && row.tool !== "unknown" ? `  (${row.tool})` : ""}`);
    console.log(`    AI policy:   ${row.ai_policy}`);
    console.log(`    confidence:  ${row.confidence} · ${row.source}`);
    if (row.evidence) console.log(`    evidence:    ${row.evidence.slice(0, 200)}`);
    console.log("");
  }
}

main();
