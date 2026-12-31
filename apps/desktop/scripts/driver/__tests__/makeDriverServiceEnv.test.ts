/*
 * Behavioral tests for the address behind the relay of a driver spec.
 */

import { describe, expect, it } from "vitest";
import { isRelayUpstreamUrl } from "../makeDriverServiceEnv";

const RELAY_ADDRESSES: ReadonlyArray<readonly [string, boolean]> = [
  ["http://127.0.0.1:54321", true],
  ["http://127.0.0.1:54321/", true],
  ["http://localhost:54321", true],
  ["http://[::1]:54321", false],
  ["http://127.0.0.1", false],
  ["http://example.test:54321", false],
  ["https://project.example.test", false],
  ["http://127.0.0.1.example.test:54321", false],
  ["http://x@127.0.0.1:54321", false],
  ["http://127.0.0.1:54321/auth", false],
  ["ftp://127.0.0.1:54321", false],
  ["127.0.0.1:54321", false],
  ["", false],
];

describe("isRelayUpstreamUrl", () => {
  it.each(RELAY_ADDRESSES)(
    "lets the relay forward to %j: %s",
    (address, isAccepted) => {
      expect(isRelayUpstreamUrl(address)).toBe(isAccepted);
    },
  );
});
