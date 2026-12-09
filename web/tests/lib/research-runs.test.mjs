// Tests for the two application-time research workers the portal can start:
// `company-research` (modes/deep.md's evidence pass) and `find-contacts`
// (modes/contacto.md's discovery + drafting).
//
// Why these exist as their own file: both run unattended on the open web, and
// both would be a privacy or honesty incident if they drifted —
//   * company-research must never invent a rating (modes/deep.md's Source rules
//     are binding), never scrape a bot-protected page, and never save a file;
//   * find-contacts must never send anything, never guess a name, and must check
//     the candidate's own phonebook before searching the web.
// Asserting on the prompt as a VALUE is the same discipline worker-capabilities
// and claude-invocation tests use: a guard that greps route.ts for marker text
// matches the route's own comments instead.
//
// Run:  node --test tests/lib/research-runs.test.mjs

import { test } from "node:test";
import assert from "node:assert/strict";
import { CAPS, KNOWN_KINDS, capabilitiesFor } from "../../src/lib/worker-capabilities.mjs";
import { toolNames, toolScopeFor } from "../../src/lib/claude-invocation.mjs";
import { buildPrompt } from "../../src/lib/run-prompts.mjs";

const REPORT = "reports/042-acme-2026-12-08.md";
const args = (kind) => ({ kind, input: "042", memory: "", today: "2026-12-08", reportFile: REPORT });

test("both research kinds are declared, and both are search-only readers", () => {
  for (const kind of ["company-research", "find-contacts"]) {
    assert.ok(KNOWN_KINDS.includes(kind), `${kind} must be in KNOWN_KINDS or /api/run refuses it`);

    // Given a worker that has to hunt the open web for evidence it was not handed
    const caps = capabilitiesFor(kind);

    // Then it declares exactly that: web search, and no write. A write grant here
    // would let a page the agent reads redirect it at cv.md.
    assert.equal(caps, CAPS.webSearchOnly, `${kind} must use the declared webSearchOnly record`);
    assert.equal(caps.writes, false, `${kind} must never write`);
    assert.equal(caps.network, "search", `${kind} must be able to search, not only fetch`);
  }
});

test("neither kind is handed a write tool or a shell", () => {
  for (const kind of ["company-research", "find-contacts"]) {
    // Given the declared policy
    const allowed = toolNames(toolScopeFor(kind).allowed);

    // Then the scope it translates to has no writing and no shell, and does have
    // the web — otherwise the prompt would be asking for a search it cannot run.
    for (const tool of ["Write", "Edit", "MultiEdit", "Bash", "NotebookEdit"]) {
      assert.ok(!allowed.includes(tool), `${kind} must not be granted ${tool}`);
    }
    assert.ok(allowed.includes("WebSearch"), `${kind} must be granted WebSearch`);
  }
});

test("company-research runs deep.md's evidence pass and nothing past it", () => {
  const prompt = buildPrompt(args("company-research"));

  // Then it names the mode (one standard, not a second one), the concrete
  // report, and the honesty rules that mode owns.
  assert.match(prompt, /modes\/deep\.md/);
  assert.ok(prompt.includes(REPORT), "the prompt must name the resolved report, not a glob");
  assert.match(prompt, /never fabricate a rating/i);
  assert.match(prompt, /not found — no usable source/);
  assert.match(prompt, /bot-protected/i);
  assert.match(prompt, /Do NOT save or edit any file/);
  // Steps 1-3 only: Step 4 is the paste-into-another-tool prompt, which a
  // headless run cannot hand to anybody.
  assert.match(prompt, /Do Steps 1 to 3 only/);
  assert.match(prompt, /VERDICT: \{5[^}]*\}\/5/);
});

test("find-contacts checks the phonebook first, caps the search, and sends nothing", () => {
  const prompt = buildPrompt(args("find-contacts"));

  assert.match(prompt, /modes\/contacto\.md/);
  assert.ok(prompt.includes(REPORT));
  // Warm leads before cold search (#4691) — the ordering is the point.
  assert.match(prompt, /data\/contacts\.tsv/);
  assert.match(prompt, /Warm leads first/);
  assert.match(prompt, /3 WebSearches/);
  // No invented people, no outreach actually performed.
  assert.match(prompt, /Never guess or invent a name/);
  assert.match(prompt, /Do NOT send, connect, message, email or click anything/);
  assert.match(prompt, /VERDICT: \{5[^}]*\}\/5/);
});

test("every kind the route dispatches still produces a prompt with a verdict", () => {
  // Given /api/run forwards any KNOWN_KIND to buildPrompt, each with the extra
  // inputs its own prompt needs (cover takes the four Step 6 answers, pdf a
  // template)
  const EXTRA = {
    cover: { coverBrief: { why: "w", problem: "p", approach: "a", tone: "mirror" } },
    pdf: { cvTemplate: "templates/cv-template.html" },
  };
  for (const kind of KNOWN_KINDS) {
    // When it builds that worker's prompt
    const prompt = buildPrompt({ ...args(kind), ...EXTRA[kind] });

    // Then it is non-empty and ends with the terminal line the run log parses —
    // a new kind that forgot it would show as a permanent "running" job.
    assert.ok(prompt.length > 200, `${kind} produced a suspiciously short prompt`);
    assert.match(prompt, /VERDICT: /, `${kind} must end with a VERDICT line`);
  }
});
