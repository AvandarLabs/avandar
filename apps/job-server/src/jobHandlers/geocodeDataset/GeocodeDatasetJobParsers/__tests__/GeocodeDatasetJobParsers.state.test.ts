import {
  makeValidState,
  SUBMISSION_ID_1,
  SUBMISSION_ID_2,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/__tests__/GeocodeDatasetJobParsers.fixtures";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
/**
 * Unit tests for `GeocodeDatasetJobParsers.parseState`, covering empty-state
 * defaults, batch record uniqueness and bounds, coordinate validation, and
 * prototype-safe `resultsByText` decoding.
 */
import { describe, expect, it } from "vitest";

describe("GeocodeDatasetJobParsers.parseState", () => {
  it("returns default empty state for an empty plain object", () => {
    expect(GeocodeDatasetJobParsers.parseState({})).toEqual({
      level: 0,
      batches: [],
      resultsByText: {},
    });
  });

  it("rejects non-plain values such as null, undefined, arrays, and Date", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(null);
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parseState(undefined);
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parseState([]);
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parseState(new Date());
    }).toThrow();
  });

  it("rejects partial non-empty state objects missing required keys", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState({ level: 1 });
    }).toThrow();
  });

  it("round-trips state with omitted optional evidence fields normalized to undefined", () => {
    const raw = JSON.parse(
      JSON.stringify({
        level: 3,
        batches: [],
        resultsByText: {
          "Av. Larco 123": {
            text: "Av. Larco 123",
            isFound: true,
            latitude: -12.1219,
            longitude: -77.0297,
          },
          "Unknown Place": {
            text: "Unknown Place",
            isFound: false,
          },
        },
      }),
    );

    const parsed = GeocodeDatasetJobParsers.parseState(raw);

    expect(parsed).toEqual({
      level: 3,
      batches: [],
      resultsByText: {
        "Av. Larco 123": {
          text: "Av. Larco 123",
          isFound: true,
          latitude: -12.1219,
          longitude: -77.0297,
          label: undefined,
          confidence: undefined,
          resultType: undefined,
        },
        "Unknown Place": {
          text: "Unknown Place",
          isFound: false,
          latitude: undefined,
          longitude: undefined,
          label: undefined,
          confidence: undefined,
          resultType: undefined,
        },
      },
    });
  });

  it("rejects unknown state keys", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState({
        ...makeValidState(),
        extraKey: "nope",
      });
    }).toThrow();
  });

  it("rejects checkpoint levels outside 0..3", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(makeValidState({ level: 4 }));
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parseState(makeValidState({ level: -1 }));
    }).toThrow();
  });

  it("rejects duplicate submissionIds across batches", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [
            {
              submissionId: SUBMISSION_ID_1,
              batchId: "batch-1",
              texts: ["A"],
              deadlineAt: "2026-12-29T05:30:00Z",
              retryUsed: false,
            },
            {
              submissionId: SUBMISSION_ID_1.toUpperCase(),
              batchId: "batch-2",
              texts: ["B"],
              deadlineAt: "2026-12-29T05:30:00Z",
              retryUsed: false,
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects duplicate batchIds across batches", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [
            {
              submissionId: SUBMISSION_ID_1,
              batchId: "batch-dup",
              texts: ["A"],
              deadlineAt: "2026-12-29T05:30:00Z",
              retryUsed: false,
            },
            {
              submissionId: SUBMISSION_ID_2,
              batchId: "batch-dup",
              texts: ["B"],
              deadlineAt: "2026-12-29T05:30:00Z",
              retryUsed: false,
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects URI-like batchId values", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [
            {
              submissionId: SUBMISSION_ID_1,
              batchId: "https://example.com/batch",
              texts: ["A"],
              deadlineAt: "2026-12-29T05:30:00Z",
              retryUsed: false,
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects duplicate texts within a batch", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [
            {
              submissionId: SUBMISSION_ID_1,
              batchId: "batch-1",
              texts: ["A", "A"],
              deadlineAt: "2026-12-29T05:30:00Z",
              retryUsed: false,
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects impossible calendar dates in batch deadlineAt", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          batches: [
            {
              submissionId: SUBMISSION_ID_1,
              batchId: "batch-1",
              texts: ["A"],
              deadlineAt: "2026-02-30T05:30:00Z",
              retryUsed: false,
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects resultsByText entries whose key does not match value.text", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        makeValidState({
          resultsByText: {
            "Key A": {
              text: "Key B",
              isFound: false,
              latitude: undefined,
              longitude: undefined,
              label: undefined,
              confidence: undefined,
              resultType: undefined,
            },
          },
        }),
      );
    }).toThrow();
  });

  it("rejects out-of-range, non-finite, partial, or missing coordinates on found results", () => {
    const invalidFoundResults = [
      { text: "A", isFound: true, latitude: 95, longitude: 0 },
      { text: "A", isFound: true, latitude: 0, longitude: -181 },
      { text: "A", isFound: true, latitude: Number.NaN, longitude: 0 },
      {
        text: "A",
        isFound: true,
        latitude: Number.POSITIVE_INFINITY,
        longitude: 0,
      },
      { text: "A", isFound: true, latitude: 10 },
      { text: "A", isFound: true },
    ];

    invalidFoundResults.forEach((result) => {
      expect(() => {
        GeocodeDatasetJobParsers.parseState({
          level: 0,
          batches: [],
          resultsByText: { A: result },
        });
      }).toThrow();
    });
  });

  it("rejects coordinates on not-found lookup results", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState({
        level: 0,
        batches: [],
        resultsByText: {
          A: { text: "A", isFound: false, latitude: 10, longitude: 20 },
        },
      });
    }).toThrow();
  });

  it("preserves dangerous property names in resultsByText without prototype pollution", () => {
    const raw = JSON.parse(
      `{
        "level": 1,
        "batches": [],
        "resultsByText": {
          "__proto__": {
            "text": "__proto__",
            "isFound": false
          },
          "constructor": {
            "text": "constructor",
            "isFound": false
          },
          "toString": {
            "text": "toString",
            "isFound": true,
            "latitude": 12.5,
            "longitude": -77.0
          }
        }
      }`,
    );

    const parsed = GeocodeDatasetJobParsers.parseState(raw);

    expect(Object.getPrototypeOf(parsed.resultsByText)).toBe(Object.prototype);
    expect(Object.hasOwn(parsed.resultsByText, "__proto__")).toBe(true);
    expect(Object.hasOwn(parsed.resultsByText, "constructor")).toBe(true);
    expect(Object.hasOwn(parsed.resultsByText, "toString")).toBe(true);
    expect(
      Object.getOwnPropertyDescriptor(parsed.resultsByText, "__proto__")?.value,
    ).toEqual({
      text: "__proto__",
      isFound: false,
      latitude: undefined,
      longitude: undefined,
      label: undefined,
      confidence: undefined,
      resultType: undefined,
    });
    expect(parsed.resultsByText.constructor).toEqual({
      text: "constructor",
      isFound: false,
      latitude: undefined,
      longitude: undefined,
      label: undefined,
      confidence: undefined,
      resultType: undefined,
    });
    expect(parsed.resultsByText.toString).toEqual({
      text: "toString",
      isFound: true,
      latitude: 12.5,
      longitude: -77.0,
      label: undefined,
      confidence: undefined,
      resultType: undefined,
    });
  });

  it("rejects __proto__ as a state envelope key", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState(JSON.parse('{"__proto__": {}}'));
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parseState(
        JSON.parse(
          '{"__proto__": {}, "level": 0, "batches": [], "resultsByText": {}}',
        ),
      );
    }).toThrow();
  });

  it("rejects non-plain resultsByText values", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState({
        level: 0,
        batches: [],
        resultsByText: null,
      });
    }).toThrow();
  });

  it("rejects confidence values outside [0, 1]", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState({
        level: 0,
        batches: [],
        resultsByText: {
          A: {
            text: "A",
            isFound: true,
            latitude: 1,
            longitude: 2,
            confidence: 1.5,
          },
        },
      });
    }).toThrow();
  });

  it("rejects malformed resultType identifiers", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parseState({
        level: 0,
        batches: [],
        resultsByText: {
          A: {
            text: "A",
            isFound: true,
            latitude: 1,
            longitude: 2,
            resultType: "bad/type",
          },
        },
      });
    }).toThrow();
  });
});
