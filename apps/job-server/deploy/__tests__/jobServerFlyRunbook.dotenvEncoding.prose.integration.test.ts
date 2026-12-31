/** Tests for fail-closed recovery fallback docs in the Fly runbook. */
import { describe, expect, it } from "vitest";
import { JobServerFlyRunbookTestFixtures } from "./JobServerFlyRunbookTestFixtures";

const FLY_DASHBOARD_DEPLOY_PATTERNS: readonly RegExp[] = [
  /Fly Dashboard/i,
  /staged/i,
  /Deploy Secrets/i,
  /fly secrets sync --app "\$FLY_APP_NAME"/,
  /fly secrets deploy --app "\$FLY_APP_NAME"/,
  /\/healthz/,
  /200/,
  /\/functions\/v1\/jobs\/wake/,
  /204/,
];

const RECOVERY_PROSE_SECTIONS = [
  {
    label: "Step 4 Fly restore",
    startMarker: "**Undo / restore Fly secrets:**",
    dashboardPatterns: [
      ...FLY_DASHBOARD_DEPLOY_PATTERNS,
      /0[^\n.]*fly deploy|first `fly deploy`/i,
    ],
  },
  {
    label: "Step 7 Edge restore",
    startMarker: "**Undo / restore edge secrets",
    dashboardPatterns: [/Supabase Dashboard/i, /Edge Functions.*Secrets/i],
  },
  {
    label: "Rotation recovery",
    startMarker:
      "If either `fly secrets import` or `supabase secrets set` fails",
    dashboardPatterns: [
      ...FLY_DASHBOARD_DEPLOY_PATTERNS,
      /Supabase Dashboard/i,
      /Edge Functions.*Secrets/i,
    ],
  },
];

const REQUIRED_PROSE_PATTERNS: readonly RegExp[] = [
  /umask 077/i,
  /trailing newline/i,
  /UTF-8 BOM/i,
  /rm -f/,
  /(?:never|do not) reuse[^\n.]*\/dev\/fd\//i,
  /empty\/EOF/i,
  /consumed descriptor/i,
  /before any Fly or Supabase write/i,
  /`'`|single quote/i,
  /trailing `\\`|trailing backslash/i,
  /line breaks/i,
  /fresh source/i,
  /coordinated secret replacement/i,
  /do not assume any UI or API preserves arbitrary binary bytes/i,
  /(?:do not|never)[^\n.]*CR[^\n.]*CRLF[^\n.]*Dashboard|textarea[^\n.]*CR[^\n.]*CRLF[^\n.]*LF/i,
  /(?:do not|never)[^\n.]*CR[^\n.]*CRLF[^\n.]*Dashboard/i,
  /textarea/i,
  /textarea[^\n.]*normaliz(?:e|es)[^\n.]*CR[^\n.]*CRLF[^\n.]*LF/i,
  /before mutating either side/i,
  /fresh single-line secret/i,
  /NUL bytes/i,
  /invalid UTF-8/i,
  /UTF-8 process environment strings/i,
  /Deno\.env\.get/,
  /neither Dashboard nor API can be relied on to restore raw NUL bytes or invalid UTF-8 bytes verbatim/i,
  /reacquire a verified valid UTF-8 original/i,
];

const STEP4_ZERO_MACHINE_PATTERNS: readonly RegExp[] = [
  /after[^\n.]*final Fly Dashboard edit/i,
  /fly secrets sync --app "\$FLY_APP_NAME"/,
  /deploying computer/i,
  /(?:do not|never|avoid)[^\n.]*fly secrets deploy/i,
  /only (?:after|if|on)[^\n.]*sync[^\n.]*succeeds?|on success/i,
  /fly secrets list --app "\$FLY_APP_NAME"/,
  /pnpm deploy:job-server|first `fly deploy`/i,
];

const STEP4_ONE_MACHINE_PATTERNS: readonly RegExp[] = [
  /Deploy Secrets/i,
  /fly secrets sync --app "\$FLY_APP_NAME"/,
  /fly secrets deploy --app "\$FLY_APP_NAME"/,
  /fly secrets list --app "\$FLY_APP_NAME"/,
  /\/healthz/,
  /200/,
  /\/functions\/v1\/jobs\/wake/,
  /204/,
];

function _extractSectionBeforeFence(
  options: Readonly<{ markdown: string; startMarker: string }>,
): string {
  const startIdx = options.markdown.indexOf(options.startMarker);
  expect(startIdx).toBeGreaterThanOrEqual(0);
  const tail = options.markdown.slice(startIdx);
  const fenceIdx = tail.indexOf("```bash");
  expect(fenceIdx).toBeGreaterThan(0);
  return tail.slice(0, fenceIdx).replace(/\s+/g, " ");
}

describe("job-server-fly-runbook.md recovery fallback documentation", () => {
  it("omits inline fly secrets set =- fallbacks, raw-stdin claims, and subshell variables in prose", () => {
    const markdown = JobServerFlyRunbookTestFixtures.readRunbookMarkdown();
    const proseOnly = markdown.replace(/```[\s\S]*?```/g, "");

    expect(markdown).not.toMatch(/fly secrets set\b[^\n]*=-/);
    expect(markdown).not.toMatch(/raw stdin|raw bytes on stdin/i);
    expect(proseOnly).not.toMatch(/\$prior_file\b|\$prior_secret_file\b/);
  });

  it.each(RECOVERY_PROSE_SECTIONS)(
    "documents hygiene, CR/CRLF Dashboard exclusion, and fallback steps in $label",
    ({ startMarker, dashboardPatterns }) => {
      const chunk = _extractSectionBeforeFence({
        markdown: JobServerFlyRunbookTestFixtures.readRunbookMarkdown(),
        startMarker,
      });

      [...REQUIRED_PROSE_PATTERNS, ...dashboardPatterns].forEach((pattern) => {
        expect(chunk).toMatch(pattern);
      });
    },
  );

  it("separates zero-machine sync-before-first-deploy guidance from existing-machine secrets deploy in Step 4", () => {
    const chunk = _extractSectionBeforeFence({
      markdown: JobServerFlyRunbookTestFixtures.readRunbookMarkdown(),
      startMarker: "**Undo / restore Fly secrets:**",
    });
    const zeroMarker = "when `machine_count` is `0`";
    const oneMarker = "when `machine_count` is `1`";
    const zeroIdx = chunk.indexOf(zeroMarker);
    const oneIdx = chunk.indexOf(oneMarker);

    expect(zeroIdx).toBeGreaterThanOrEqual(0);
    expect(oneIdx).toBeGreaterThan(zeroIdx);

    const zeroMachineClause = chunk.slice(zeroIdx, oneIdx);
    const oneMachineClause = chunk.slice(oneIdx);

    STEP4_ZERO_MACHINE_PATTERNS.forEach((pattern) => {
      expect(zeroMachineClause).toMatch(pattern);
    });
    STEP4_ONE_MACHINE_PATTERNS.forEach((pattern) => {
      expect(oneMachineClause).toMatch(pattern);
    });
  });
});
