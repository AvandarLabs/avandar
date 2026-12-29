import { ReleaseNotesCli } from "@ava-cli/ReleaseCli/ReleaseNotesCli/ReleaseNotesCli";
import { vi } from "vitest";

/** Run `ava release notes --dry-run` with no `--version`, as typed. */
export async function runWithoutVersion(): Promise<void> {
  await ReleaseNotesCli.state.action?.({
    // Acclimate types every declared option as present, but hands the action
    // `undefined` for an omitted `--version`, which is the case under test.
    /* oxlint-disable-next-line avandar/no-double-assertion --
       Acclimate types the option as a string, but the action receives
       undefined when --version is omitted, and that is the case under test */
    version: undefined as unknown as string,
    dryRun: true,
    update: false,
  });
}

/**
 * Release tags as `git tag --sort=v:refname` sorts them, including suffixed
 * tags from a retired release line that are not releases.
 */
export const MIXED_RELEASE_TAGS = [
  "v0.14.1",
  "v0.14.2",
  "v0.15.0-alpha",
  "v0.15.1-alpha",
];

/** The boolean options Acclimate parses out of one accepted-flag case. */
export type ParsedReleaseNotesFlags = { dryRun: boolean; update: boolean };

/** What Acclimate's argument parser wrote to `process.stderr`. */
const stderrChunks: string[] = [];

/** Start collecting what Acclimate writes to `process.stderr`. */
export function captureStderr(): void {
  stderrChunks.length = 0;
  vi.spyOn(process.stderr, "write").mockImplementation((chunk) => {
    stderrChunks.push(String(chunk));
    return true;
  });
}

/** Combine `Acclimate.log` spy output and captured `process.stderr` chunks. */
export function getLoggedText(logSpy: ReturnType<typeof vi.spyOn>): string {
  return [
    ...logSpy.mock.calls.map((call) => {
      return call
        .map((arg) => {
          return typeof arg === "string" ? arg : JSON.stringify(arg);
        })
        .join(" ");
    }),
    ...stderrChunks,
  ].join("\n");
}
