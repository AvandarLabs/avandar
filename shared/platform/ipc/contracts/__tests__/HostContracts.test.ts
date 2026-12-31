/**
 * Contract validation tests for the desktop host IPC boundary against the
 * shared JSON fixture parsed by both TypeScript and Rust.
 */

import { describe, expect, it } from "vitest";
import {
  makeLeakActionsFromMarker,
  PROFILE_ERROR_CODES,
  SAMPLES,
  SECRET_MARKERS,
  SESSION_ERRORS,
} from "$/platform/ipc/contracts/__tests__/HostContracts.fixtures.ts";
import {
  HOST_EVENT_KINDS,
  HostContracts,
} from "$/platform/ipc/contracts/HostContracts.ts";
import { SessionContracts } from "$/platform/ipc/contracts/SessionContracts/SessionContracts.ts";

function _captureThrownError(action: () => unknown): Error {
  try {
    action();
  } catch (error) {
    if (error instanceof Error) {
      return error;
    }
    throw new Error("Expected validator to throw an Error");
  }
  throw new Error("Expected validator to throw");
}

function _expectRedactedFailure(options: {
  action: () => unknown;
  marker: string;
}): void {
  const error = _captureThrownError(options.action);
  expect(error.message).not.toContain(options.marker);
  expect(String(error)).not.toContain(options.marker);
  expect(JSON.stringify(error)).not.toContain(options.marker);
}

describe("HostContracts wire names and limits", () => {
  it("matches the reviewed operation names, event channel, and limits", () => {
    expect(HostContracts.EVENT_CHANNEL).toBe(SAMPLES.wire.eventChannel);
    expect([
      HostContracts.snapshot.name,
      HostContracts.retry.name,
      HostContracts.setMenu.name,
      HostContracts.closeReply.name,
      SessionContracts.snapshot.name,
      SessionContracts.signOut.name,
      SessionContracts.startLogin.name,
      SessionContracts.cancelLogin.name,
    ]).toEqual(SAMPLES.wire.operations);
    expect(HOST_EVENT_KINDS).toEqual(SAMPLES.wire.eventKinds);
    expect(HostContracts.LIMITS.MAX_SAFE_INTEGER).toBe(
      SAMPLES.wire.maxSafeInteger,
    );
    expect(HostContracts.LIMITS.MAX_PAYLOAD_BYTES).toBe(
      SAMPLES.wire.maxPayloadBytes,
    );
    expect(HostContracts.LIMITS.MAX_MENU_LABEL_LENGTH).toBe(
      SAMPLES.wire.maxMenuLabelLength,
    );
    expect(HostContracts.LIMITS.MAX_ERROR_DETAIL_ENTRIES).toBe(
      SAMPLES.wire.maxErrorDetailEntries,
    );
  });
});

describe("HostContracts valid samples", () => {
  it.each(
    SAMPLES.valid.snapshots.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid snapshot sample %d", (_index, sample) => {
    expect(HostContracts.parseSnapshot(sample)).toEqual(sample);
    expect(HostContracts.snapshot.parseResponse(sample)).toEqual(sample);
  });

  it.each(
    SAMPLES.valid.events.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid event sample %d", (_index, sample) => {
    expect(HostContracts.parseEvent(sample)).toEqual(sample);
  });

  it.each(
    SAMPLES.valid.errors.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid error sample %d", (_index, sample) => {
    expect(HostContracts.parseError(sample)).toEqual(sample);
  });

  it.each(
    SAMPLES.valid.retryRequests.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid retry request sample %d", (_index, sample) => {
    expect(HostContracts.retry.parseRequest(sample)).toEqual(sample);
  });

  it.each(
    SAMPLES.valid.setMenuRequests.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid setMenu request sample %d", (_index, sample) => {
    expect(HostContracts.setMenu.parseRequest(sample)).toEqual(sample);
  });

  it.each(
    SAMPLES.valid.closeReplyRequests.map((sample, index) => {
      return [index, sample] as const;
    }),
  )("accepts valid closeReply request sample %d", (_index, sample) => {
    expect(HostContracts.closeReply.parseRequest(sample)).toEqual(sample);
  });

  it("accepts empty snapshot requests and void ack responses", () => {
    expect(HostContracts.snapshot.parseRequest({})).toEqual({});
    expect(HostContracts.retry.parseResponse(null)).toBeUndefined();
    expect(HostContracts.retry.parseResponse(undefined)).toBeUndefined();
    expect(HostContracts.setMenu.parseResponse(null)).toBeUndefined();
    expect(HostContracts.closeReply.parseResponse(null)).toBeUndefined();
  });

  it("distinguishes retryable, non-retryable, and bare failed parts", () => {
    const bare = HostContracts.parseSnapshot({
      seq: 1,
      platform: "desktop",
      parts: { session: "ready", database: "failed", query: "ready" },
    });
    const retryable = HostContracts.parseSnapshot({
      seq: 2,
      platform: "desktop",
      parts: { session: "ready", database: "failed", query: "ready" },
      partErrors: {
        database: { code: "internal_error", retryable: true, details: {} },
      },
    });
    const nonRetryable = HostContracts.parseSnapshot({
      seq: 3,
      platform: "desktop",
      parts: { session: "ready", database: "failed", query: "ready" },
      partErrors: {
        database: { code: "internal_error", retryable: false, details: {} },
      },
    });
    expect(bare.partErrors?.database?.retryable).toBeUndefined();
    expect(retryable.partErrors?.database?.retryable).toBe(true);
    expect(nonRetryable.partErrors?.database?.retryable).toBe(false);
  });
});

describe("HostContracts malformed samples", () => {
  it.each(SAMPLES.malformed.snapshots)(
    "rejects malformed snapshot: $name",
    ({ value }) => {
      expect(() => {
        HostContracts.parseSnapshot(value);
      }).toThrow();
      expect(() => {
        HostContracts.snapshot.parseResponse(value);
      }).toThrow();
    },
  );

  it.each(SAMPLES.malformed.events)(
    "rejects malformed event: $name",
    ({ value }) => {
      expect(() => {
        HostContracts.parseEvent(value);
      }).toThrow();
    },
  );

  it.each(SAMPLES.malformed.errors)(
    "rejects malformed error: $name",
    ({ value }) => {
      expect(() => {
        HostContracts.parseError(value);
      }).toThrow();
    },
  );

  it.each(SAMPLES.malformed.retryRequests)(
    "rejects malformed retry request: $name",
    ({ value }) => {
      expect(() => {
        HostContracts.retry.parseRequest(value);
      }).toThrow();
    },
  );

  it.each(SAMPLES.malformed.setMenuRequests)(
    "rejects malformed setMenu request: $name",
    ({ value }) => {
      expect(() => {
        HostContracts.setMenu.parseRequest(value);
      }).toThrow();
    },
  );

  it.each(SAMPLES.malformed.closeReplyRequests)(
    "rejects malformed closeReply request: $name",
    ({ value }) => {
      expect(() => {
        HostContracts.closeReply.parseRequest(value);
      }).toThrow();
    },
  );

  it("rejects non-empty snapshot requests and non-void ack responses", () => {
    expect(() => {
      HostContracts.snapshot.parseRequest({ source: "main" });
    }).toThrow();
    expect(() => {
      HostContracts.retry.parseResponse({ ok: true });
    }).toThrow();
    expect(() => {
      HostContracts.setMenu.parseResponse("ok");
    }).toThrow();
    expect(() => {
      HostContracts.closeReply.parseResponse(1);
    }).toThrow();
  });

  it("rejects positional array snapshot requests", () => {
    expect(() => {
      HostContracts.snapshot.parseRequest([]);
    }).toThrow();
  });

  it("rejects non-finite error detail numbers", () => {
    expect(() => {
      HostContracts.parseError({
        code: "internal_error",
        retryable: true,
        details: { ratio: Number.NaN },
      });
    }).toThrow();
    expect(() => {
      HostContracts.parseError({
        code: "internal_error",
        retryable: true,
        details: { ratio: Number.POSITIVE_INFINITY },
      });
    }).toThrow();
  });

  it("rejects oversized setMenu payloads above the wire byte budget", () => {
    const oversizedLabel = "é".repeat(120);
    expect(() => {
      HostContracts.setMenu.parseRequest({
        labels: {
          app: oversizedLabel,
          file: oversizedLabel,
          edit: oversizedLabel,
          window: oversizedLabel,
          help: oversizedLabel,
          about: oversizedLabel,
          close: oversizedLabel,
          quit: oversizedLabel,
          undo: oversizedLabel,
          redo: oversizedLabel,
          cut: oversizedLabel,
          copy: oversizedLabel,
          paste: oversizedLabel,
          selectAll: oversizedLabel,
          minimize: oversizedLabel,
          zoom: oversizedLabel,
        },
        padding: "x".repeat(SAMPLES.wire.maxPayloadBytes),
      });
    }).toThrow("maximum byte budget");
  });

  it("redacts planted marker secrets from thrown validation errors", () => {
    SECRET_MARKERS.forEach((marker) => {
      makeLeakActionsFromMarker(marker).forEach((action) => {
        _expectRedactedFailure({ marker, action });
      });
    });
  });
});

describe("HostContracts sequence reconciliation", () => {
  it("requests a resnapshot when an event skips a sequence number", () => {
    expect(
      HostContracts.getSequenceAction({ lastSeq: 7, incomingSeq: 9 }),
    ).toBe("resnapshot");
  });

  it("applies the immediate next sequence and ignores duplicates", () => {
    expect(
      HostContracts.getSequenceAction({ lastSeq: 7, incomingSeq: 8 }),
    ).toBe("apply");
    expect(
      HostContracts.getSequenceAction({ lastSeq: 7, incomingSeq: 7 }),
    ).toBe("ignore");
    expect(
      HostContracts.getSequenceAction({ lastSeq: 7, incomingSeq: 3 }),
    ).toBe("ignore");
  });
});

describe("session recovery failures", () => {
  it.each(SESSION_ERRORS)("preserves $code", (error) => {
    expect(HostContracts.parseError(error)).toEqual(error);
  });
});

describe("profile recovery failures", () => {
  it.each(PROFILE_ERROR_CODES)(
    "preserves %s and rejects private reason strings",
    (code) => {
      const error = {
        code,
        retryable: code !== "profile_lease_lost",
        details: {},
      };
      expect(HostContracts.parseError(error)).toEqual(error);
      SECRET_MARKERS.forEach((marker) => {
        _expectRedactedFailure({
          marker,
          action: () => {
            return HostContracts.parseError({
              ...error,
              details: { reason: marker },
            });
          },
        });
      });
    },
  );
});
