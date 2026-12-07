/** Shared fixtures and assertions for `ngrok-url` route tests. */

import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import Fastify from "fastify";
import { expect } from "vitest";
import type { FastifyInstance } from "fastify";

type MockReadFile = typeof readFile & {
  mockResolvedValue: (value: string) => void;
  mockRejectedValue: (value: unknown) => void;
};

type MockWriteFile = typeof writeFile & {
  mockResolvedValue: (value: void) => void;
};

type MockRename = typeof rename & {
  mockResolvedValue: (value: void) => void;
};

type MockMkdir = typeof mkdir & {
  mockResolvedValue: (value: void) => void;
};

/** Bearer secret used across `ngrok-url` route tests. */
export const AUTH_SECRET = "test-secret";

/** Authorization header matching `AUTH_SECRET` for `ngrok-url` route tests. */
export const AUTH_HEADER = `Bearer ${AUTH_SECRET}`;

/** Target row shape persisted in the dev fanout targets JSON file. */
export type NgrokDevUrlTarget = Readonly<{
  url: string;
  dateAdded: string;
  lastAccessedDate: string | null;
}>;

/** Loosely typed target dates returned from JSON response assertions. */
export type UnknownTargetDates = {
  dateAdded?: unknown;
  lastAccessedDate?: unknown;
};

/** Primary test dev target without a last-accessed timestamp. */
export const TARGET_A: NgrokDevUrlTarget = {
  /** URL used by the ngrok-url/__tests__/ngrok-url.fixtures test assertions. */
  url: "https://a.example",
  /**
   * Date added used by the ngrok-url/__tests__/ngrok-url.fixtures test
   * assertions.
   */
  dateAdded: "2026-01-01T00:00:00.000Z",
  /**
   * Last accessed date used by the ngrok-url/__tests__/ngrok-url.fixtures test
   * assertions.
   */
  lastAccessedDate: null,
};

/** Secondary test dev target with a base path and last-accessed timestamp. */
export const TARGET_B: NgrokDevUrlTarget = {
  /** URL used by the ngrok-url/__tests__/ngrok-url.fixtures test assertions. */
  url: "https://b.example/base",
  /**
   * Date added used by the ngrok-url/__tests__/ngrok-url.fixtures test
   * assertions.
   */
  dateAdded: "2026-01-02T00:00:00.000Z",
  /**
   * Last accessed date used by the ngrok-url/__tests__/ngrok-url.fixtures test
   * assertions.
   */
  lastAccessedDate: "2026-01-03T00:00:00.000Z",
};

const ISO_TIMESTAMP_REGEX: RegExp = new RegExp(
  [
    "^",
    "\\d{4}-\\d{2}-\\d{2}T",
    "\\d{2}:\\d{2}:\\d{2}",
    "(?:\\.\\d{3})?",
    "(?:Z|[+-]\\d{2}:\\d{2})",
    "$",
  ].join(""),
);

/** Asserts that a response timestamp field is a parseable ISO-8601 string. */
export function expectIsISOTimestamp(value: unknown): void {
  expect(typeof value).toBe("string");
  expect(String(value)).toMatch(ISO_TIMESTAMP_REGEX);
  expect(Number.isFinite(Date.parse(String(value)))).toBe(true);
}

/** Asserts that a response timestamp field is either `null` or ISO-8601. */
export function expectIsISOTimestampOrNull(value: unknown): void {
  if (value === null) {
    return;
  }
  expectIsISOTimestamp(value);
}

/** Builds a Fastify test server with the `ngrok-url` routes registered. */
export async function createNgrokUrlTestServer(): Promise<FastifyInstance> {
  const { registerNgrokUrlRoutes } = await import("../");
  const server: FastifyInstance = Fastify({ logger: false });
  await server.register(registerNgrokUrlRoutes);
  return server;
}

/** Resets mocked fs write helpers to resolve cleanly for a test run. */
export function resetFsWriteMocks(): void {
  (writeFile as unknown as MockWriteFile).mockResolvedValue(undefined);
  (rename as unknown as MockRename).mockResolvedValue(undefined);
  (mkdir as unknown as MockMkdir).mockResolvedValue(undefined);
}

/** Stubs `readFile` to return the given serialized target list. */
export function mockNgrokDevUrlsJson(options: {
  targets: readonly NgrokDevUrlTarget[];
}): void {
  const mockedReadFile = readFile as unknown as MockReadFile;
  mockedReadFile.mockResolvedValue(
    JSON.stringify({ targets: options.targets }),
  );
}

/** Stubs `readFile` to reject with an ENOENT error for missing files. */
export function mockNgrokDevUrlsJsonMissing(): void {
  const mockedReadFile = readFile as unknown as MockReadFile;
  const error = new Error("missing") as Error & { code: string };
  error.code = "ENOENT";
  mockedReadFile.mockRejectedValue(error);
}
