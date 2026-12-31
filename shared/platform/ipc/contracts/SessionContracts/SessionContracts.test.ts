/**
 * Contract tests for the session commands of the desktop window against the
 * shared JSON fixture parsed by both TypeScript and Rust.
 */

import { describe, expect, it } from "vitest";
import { SAMPLES } from "$/platform/ipc/contracts/__tests__/HostContracts.fixtures.ts";
import {
  SESSION_STATES,
  SessionContracts,
} from "$/platform/ipc/contracts/SessionContracts/SessionContracts.ts";

const TOKEN = "MARKER_SECRET_TOKEN_001";
const VALID_SNAPSHOT = {
  seq: 4,
  state: "online",
  identity: {
    person: "11111111-1111-4111-8111-111111111111",
    name: "Zoë Example",
    lastCheck: 1_800_000_000_000,
  },
} as const;

describe("SessionContracts", () => {
  it("names the reviewed states", () => {
    expect(SESSION_STATES).toEqual(SAMPLES.wire.sessionStates);
  });

  it.each(
    SAMPLES.valid.sessionSnapshots.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid session snapshot sample %d", (_index, sample) => {
    expect(SessionContracts.snapshot.parseResponse(sample)).toEqual(sample);
  });

  it.each(SAMPLES.malformed.sessionSnapshots)(
    "rejects malformed session snapshot: $name",
    ({ value }) => {
      expect(() => {
        SessionContracts.snapshot.parseResponse(value);
      }).toThrow();
    },
  );

  it.each(["accessToken", "refreshToken", "token", "email"])(
    "refuses the extra field %s without repeating its value",
    (field) => {
      expect(SessionContracts.snapshot.parseResponse(VALID_SNAPSHOT)).toEqual(
        VALID_SNAPSHOT,
      );
      [
        { ...VALID_SNAPSHOT, [field]: TOKEN },
        {
          ...VALID_SNAPSHOT,
          identity: { ...VALID_SNAPSHOT.identity, [field]: TOKEN },
        },
      ].forEach((snapshot) => {
        const parse = () => {
          return SessionContracts.snapshot.parseResponse(snapshot);
        };
        expect(parse).toThrow("Invalid host IPC payload");
        expect(parse).not.toThrow(TOKEN);
      });
    },
  );

  it("refuses arguments to either session command", () => {
    expect(SessionContracts.snapshot.parseRequest({})).toEqual({});
    expect(SessionContracts.signOut.parseRequest({})).toEqual({});
    expect(() => {
      SessionContracts.signOut.parseRequest({ person: "somebody" });
    }).toThrow();
  });

  it("acknowledges a sign-out without a value", () => {
    expect(SessionContracts.signOut.parseResponse(null)).toBeUndefined();
    expect(() => {
      SessionContracts.signOut.parseResponse({ token: TOKEN });
    }).toThrow();
  });
});
