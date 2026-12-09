// The Explore "search every company" option is a sentinel, not a big number:
// -1 means "no per-source cap". It has to survive the filter codec (request
// body, URL, localStorage) without being clamped up to the slider's minimum,
// which would silently turn the widest possible search into the narrowest.
//
// Run:  node --test tests/lib/explore-limit.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";

const { ALL_COMPANIES, DEFAULT_FILTERS, parseExplorePatch, filtersToParams, paramsToFilters } =
  await import("../../src/lib/explore.ts");

test("-1 passes the codec intact instead of being clamped to the slider minimum", () => {
  assert.equal(ALL_COMPANIES, -1);
  assert.equal(parseExplorePatch({ limit: ALL_COMPANIES }).limitPerAts, ALL_COMPANIES);
  assert.equal(parseExplorePatch({ limitPerAts: ALL_COMPANIES }).limitPerAts, ALL_COMPANIES);
  // A hand-built request may spell it as a string.
  assert.equal(parseExplorePatch({ limit: "-1" }).limitPerAts, ALL_COMPANIES);
});

test("ordinary caps still clamp to 50..500 and a junk value falls back", () => {
  assert.equal(parseExplorePatch({ limit: 500 }).limitPerAts, 500);
  assert.equal(parseExplorePatch({ limit: 5000 }).limitPerAts, 500);
  assert.equal(parseExplorePatch({ limit: 10 }).limitPerAts, 50);
  assert.equal(parseExplorePatch({ limit: "abc" }).limitPerAts, DEFAULT_FILTERS.limitPerAts);
});

test("an uncapped filter round-trips through the shareable URL", () => {
  const all = { ...DEFAULT_FILTERS, limitPerAts: ALL_COMPANIES };
  const qs = filtersToParams(all);
  assert.match(qs, /(^|&)limit=-1(&|$)/);
  assert.equal(paramsToFilters(new URLSearchParams(qs)).limitPerAts, ALL_COMPANIES);
  // The default stays out of the URL, as before.
  assert.equal(filtersToParams(DEFAULT_FILTERS).includes("limit="), false);
});
