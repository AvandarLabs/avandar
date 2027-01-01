/**
 * Contract tests for the session commands of the desktop window against the
 * shared JSON fixture parsed by both TypeScript and Rust.
 */

import { describe, expect, it } from "vitest";
import { SAMPLES } from "$/platform/ipc/contracts/__tests__/HostContracts.fixtures.ts";
import {
  LOGIN_STATUSES,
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
    expect(LOGIN_STATUSES).toEqual(SAMPLES.wire.loginStatuses);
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

  it.each(["snapshot", "signOut", "startLogin"] as const)(
    "refuses arguments to %s",
    (command) => {
      expect(SessionContracts[command].parseRequest({})).toEqual({});
      expect(() => {
        SessionContracts[command].parseRequest({ person: "somebody" });
      }).toThrow();
    },
  );

  it("accepts a cancel request with a sign-in, answered with no value", () => {
    SAMPLES.valid.cancelLoginRequests.forEach((sample) => {
      expect(SessionContracts.cancelLogin.parseRequest(sample)).toEqual(sample);
    });
    expect(SessionContracts.cancelLogin.parseResponse(null)).toBeUndefined();
  });

  it.each(SAMPLES.malformed.cancelLoginRequests)(
    "rejects malformed cancelLogin request: $name",
    ({ value }) => {
      expect(() => {
        SessionContracts.cancelLogin.parseRequest(value);
      }).toThrow();
    },
  );

  it("takes the ID of a started browser sign-in, and never an address", () => {
    const id = "22222222-2222-4222-8222-222222222222";
    expect(SessionContracts.startLogin.parseResponse(id)).toBe(id);
    [
      `https://example.supabase.co/auth/v1/oauth/authorize?state=${TOKEN}`,
      { id, state: TOKEN },
      null,
    ].forEach((response) => {
      const parse = () => {
        return SessionContracts.startLogin.parseResponse(response);
      };
      expect(parse).toThrow("Invalid host IPC payload");
      expect(parse).not.toThrow(TOKEN);
    });
  });

  it("acknowledges a sign-out without a value", () => {
    expect(SessionContracts.signOut.parseResponse(null)).toBeUndefined();
    expect(() => {
      SessionContracts.signOut.parseResponse({ token: TOKEN });
    }).toThrow();
  });
});
