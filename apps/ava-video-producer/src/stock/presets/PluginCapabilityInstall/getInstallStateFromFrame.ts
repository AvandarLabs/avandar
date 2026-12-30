import { INSTALL_CUES } from "./installCues";
import type { Input } from "./PluginCapabilityInstall.schema";

/** What has happened by a frame. Everything that is drawn follows from it. */
export type InstallState = {
  /** What the place of the tool says. */
  status: "emptySocket" | "installed" | "deferred";
  /** Whether the result has opened. It never does for a deferred tool. */
  hasResult: boolean;
  /** The rows counted so far, from the first one on. */
  numRead: number;
  /** The row being read, or undefined between and after the readings. */
  readingIndex: number | undefined;
};

/**
 * One seat and one row index for the whole graphic, so that no row is read
 * and nothing is counted before the tool sits in its place.
 */
export function getInstallStateFromFrame({
  frame,
  input,
}: Readonly<{ frame: number; input: Input }>): InstallState {
  const { seated, resultOpens, firstRow, rowFrames, rests } = INSTALL_CUES;
  const isInstalled = input.installation.choice === "install";
  const numCues = Math.floor((frame - firstRow) / rowFrames) + 1;
  const numRead = isInstalled
    ? Math.min(Math.max(numCues, 0), input.records.length)
    : 0;
  const nextCue = Math.min(firstRow + numRead * rowFrames, rests);
  return {
    status:
      frame < seated ? "emptySocket" : isInstalled ? "installed" : "deferred",
    hasResult: isInstalled && frame >= resultOpens,
    numRead,
    readingIndex: numRead > 0 && frame < nextCue ? numRead - 1 : undefined,
  };
}
