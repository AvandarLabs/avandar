/*
 * Tail-preserving bounded byte capture, bounded file tail reading, and
 * truncation-boundary cleanup helpers for desktop driver process logs.
 */

import { open } from "node:fs/promises";

/** Bounded tail-preserving byte collector for one child stdio stream. */
export type TailByteCapture = {
  push: (chunk: Buffer) => void;
  finalizeUtf8: () => { text: string; truncated: boolean };
};

/** Marker line inserted when front-truncating an over-cap log stream. */
export const TRUNCATED_LOG_HEADER = "[...earlier log output truncated...]";

function _trimFrontChunksInPlace(state: {
  chunks: Buffer[];
  excessBytes: number;
}): void {
  if (state.excessBytes <= 0 || state.chunks.length === 0) {
    return;
  }
  const first = state.chunks[0];
  if (first === undefined) {
    return;
  }
  if (first.length <= state.excessBytes) {
    state.chunks.shift();
    _trimFrontChunksInPlace({
      chunks: state.chunks,
      excessBytes: state.excessBytes - first.length,
    });
    return;
  }
  state.chunks[0] = Buffer.from(first.subarray(state.excessBytes));
}

/**
 * Creates a bounded per-stream byte buffer that retains the newest `maxBytes`
 * bytes of output and tracks whether earlier bytes were dropped.
 *
 * Used by the driver process runner so noisy stdout cannot starve stderr and
 * crash diagnostics at the end of a long run survive.
 */
export function makeTailByteCapture(maxBytes: number): TailByteCapture {
  const safeMax = Math.max(0, Math.floor(maxBytes));
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  let truncated = false;

  return {
    push: (chunk: Buffer): void => {
      if (chunk.length === 0) {
        return;
      }
      if (safeMax === 0) {
        truncated = true;
        return;
      }
      if (chunk.length >= safeMax) {
        if (totalBytes > 0 || chunk.length > safeMax) {
          truncated = true;
        }
        chunks.length = 0;
        chunks.push(Buffer.from(chunk.subarray(chunk.length - safeMax)));
        totalBytes = safeMax;
        return;
      }
      chunks.push(Buffer.from(chunk));
      totalBytes += chunk.length;
      if (totalBytes > safeMax) {
        truncated = true;
        _trimFrontChunksInPlace({ chunks, excessBytes: totalBytes - safeMax });
        totalBytes = safeMax;
      }
    },
    finalizeUtf8: (): { text: string; truncated: boolean } => {
      return {
        text: Buffer.concat(chunks).toString("utf8"),
        truncated,
      };
    },
  };
}

/**
 * Reads up to the final `maxBytes` bytes of a UTF-8 log file from disk,
 * reporting whether bytes before the read window were omitted.
 */
export async function readTailFileUtf8(
  options: Readonly<{ filePath: string; maxBytes: number }>,
): Promise<{ text: string; truncated: boolean }> {
  const maxBytes = Math.max(0, Math.floor(options.maxBytes));
  if (maxBytes === 0) {
    return { text: "", truncated: false };
  }
  const handle = await open(options.filePath, "r").catch(() => {
    return undefined;
  });
  if (handle === undefined) {
    return { text: "", truncated: false };
  }
  try {
    const fileStats = await handle.stat();
    if (!fileStats.isFile() || fileStats.size === 0) {
      return { text: "", truncated: false };
    }
    const startOffset = Math.max(0, fileStats.size - maxBytes);
    const toRead = Math.min(fileStats.size, maxBytes);
    const buffer = Buffer.alloc(toRead);
    const { bytesRead } = await handle.read(buffer, 0, toRead, startOffset);
    return {
      text: buffer.subarray(0, bytesRead).toString("utf8"),
      truncated: startOffset > 0,
    };
  } finally {
    await handle.close().catch(() => {
      return undefined;
    });
  }
}

/**
 * Drops the incomplete leading line up to the first newline when a stream or
 * log file was front-truncated, preventing mid-secret fragments from surviving
 * without their key prefix. Suppresses an unbroken over-cap single line.
 */
export function stripLeadingTruncatedFragment(
  options: Readonly<{ text: string; truncated: boolean }>,
): string {
  if (!options.truncated) {
    return options.text;
  }
  const newlineIndex = options.text.indexOf("\n");
  if (newlineIndex === -1) {
    return "";
  }
  return `${TRUNCATED_LOG_HEADER}\n${options.text.slice(newlineIndex + 1)}`;
}
