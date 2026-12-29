/** Tests for fail-closed recovery fallback docs in the Fly runbook. */
import { describe, expect, it } from "vitest";
import { readRunbookMarkdown } from "./jobServerFlyRunbook.fixtures";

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
    const markdown = readRunbookMarkdown();
    const proseOnly = markdown.replace(/```[\s\S]*?```/g, "");

    expect(markdown).not.toMatch(/fly secrets set\b[^\n]*=-/);
    expect(markdown).not.toMatch(/raw stdin|raw bytes on stdin/i);
    expect(proseOnly).not.toMatch(/\$prior_file\b|\$prior_secret_file\b/);
  });

  it.each(RECOVERY_PROSE_SECTIONS)(
    "documents hygiene, CR/CRLF Dashboard exclusion, and fallback steps in $label",
    ({ startMarker, dashboardPatterns }) => {
      const chunk = _extractSectionBeforeFence({
        markdown: readRunbookMarkdown(),
        startMarker,
      });

      [...REQUIRED_PROSE_PATTERNS, ...dashboardPatterns].forEach((pattern) => {
        expect(chunk).toMatch(pattern);
      });
    },
  );
});
