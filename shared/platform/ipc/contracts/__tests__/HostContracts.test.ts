/**
 * Contract validation tests for the desktop host IPC boundary against the
 * shared JSON fixture parsed by both TypeScript and Rust.
 */

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { HostContracts } from "$/platform/ipc/contracts/HostContracts.ts";

type MalformedCase = {
  name: string;
  value: unknown;
};

type WireSamples = {
  eventChannel: string;
  operations: string[];
  parts: string[];
  partStates: string[];
  eventKinds: string[];
  closeReasons: string[];
  menuActions: string[];
  maxSafeInteger: number;
  maxPayloadBytes: number;
  maxMenuLabelLength: number;
  maxErrorDetailEntries: number;
};

type ValidSamples = {
  snapshots: unknown[];
  events: unknown[];
  errors: unknown[];
  retryRequests: unknown[];
  setMenuRequests: unknown[];
  closeReplyRequests: unknown[];
};

type MalformedSamples = {
  snapshots: MalformedCase[];
  events: MalformedCase[];
  errors: MalformedCase[];
  retryRequests: MalformedCase[];
  setMenuRequests: MalformedCase[];
  closeReplyRequests: MalformedCase[];
};

type HostSamples = {
  wire: WireSamples;
  valid: ValidSamples;
  malformed: MalformedSamples;
};

const SAMPLES = JSON.parse(
  readFileSync(
    fileURLToPath(new URL("../host.samples.json", import.meta.url)),
    "utf8",
  ),
) as HostSamples;

function _captureThrownError(action: () => unknown): Error {
  try {
    action();
  } catch (error) {
    expect(error).toBeInstanceOf(Error);
    return error as Error;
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
    ]).toEqual(SAMPLES.wire.operations);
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
    const markers = [
      "MARKER_BEARER_TOKEN_9f8e7d",
      "MARKER_PASSWORD_hunter2_secret",
      "SELECT secret_col FROM private_users",
      "/Users/alice/Library/Application Support/Avandar/private.db",
    ];

    markers.forEach((marker) => {
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseError({
            code: marker,
            retryable: false,
            details: {},
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseError({
            code: "invalid_payload",
            retryable: false,
            details: { leak: marker },
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseError({
            code: "invalid_payload",
            retryable: false,
            details: { [marker]: 1 },
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.retry.parseRequest({
            part: "session",
            [marker]: true,
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseSnapshot({
            seq: 1,
            platform: "desktop",
            parts: {
              session: "ready",
              database: "ready",
              query: "ready",
            },
            [marker]: marker,
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseEvent({
            seq: 1,
            kind: "menu",
            payload: { action: "about", [marker]: marker },
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseSnapshot({
            seq: 1,
            platform: "desktop",
            parts: {
              session: "ready",
              database: "ready",
              query: "failed",
            },
            partErrors: {
              query: {
                code: "internal_error",
                retryable: false,
                details: { leak: marker },
              },
            },
          });
        },
      });
      _expectRedactedFailure({
        marker,
        action: () => {
          HostContracts.parseEvent({
            seq: 1,
            kind: "parts",
            payload: {
              session: "ready",
              database: "failed",
              query: "ready",
              partErrors: {
                [marker]: {
                  code: "internal_error",
                  retryable: true,
                  details: {},
                },
              },
            },
          });
        },
      });
    });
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
    expect(
      (bare as { partErrors?: Record<string, { retryable: boolean }> })
        .partErrors?.database?.retryable,
    ).toBeUndefined();
    expect(
      (retryable as { partErrors?: Record<string, { retryable: boolean }> })
        .partErrors?.database?.retryable,
    ).toBe(true);
    expect(
      (nonRetryable as { partErrors?: Record<string, { retryable: boolean }> })
        .partErrors?.database?.retryable,
    ).toBe(false);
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
