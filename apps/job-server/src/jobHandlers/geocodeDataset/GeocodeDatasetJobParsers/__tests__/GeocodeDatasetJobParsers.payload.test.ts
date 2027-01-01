import {
  COL_A,
  COL_B,
  COL_C,
  COL_D,
  COL_E,
  COL_F,
  COL_G,
  makeValidPayload,
} from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/__tests__/GeocodeDatasetJobParsers.fixtures";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
/**
 * Unit tests for `GeocodeDatasetJobParsers.parsePayload`, covering strict
 * snapshot validation, address column IDs, ISO timestamps, and
 * prototype-safe key enforcement.
 */
import { describe, expect, it } from "vitest";

describe("GeocodeDatasetJobParsers.parsePayload", () => {
  it("round-trips exact enqueue JSON preserving microsecond updatedAt verbatim", () => {
    const raw = JSON.parse(JSON.stringify(makeValidPayload()));
    const parsed = GeocodeDatasetJobParsers.parsePayload(raw);

    expect(parsed).toEqual(makeValidPayload());
    expect(parsed.updatedAt).toBe("2026-12-29T05:00:00.123456Z");
  });

  it("preserves explicit numeric timezone offset timestamps verbatim", () => {
    const payload = makeValidPayload({
      updatedAt: "2026-12-29T00:00:00.654321+00:00",
    });

    const parsed = GeocodeDatasetJobParsers.parsePayload(payload);

    expect(parsed.updatedAt).toBe("2026-12-29T00:00:00.654321+00:00");
  });

  it("rejects non-object payloads", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(null);
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload([]);
    }).toThrow();
  });

  it("rejects missing required snapshot keys", () => {
    const { language: _omitted, ...missingSnapshotKey } = makeValidPayload();

    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(missingSnapshotKey);
    }).toThrow();
  });

  it("rejects unknown keys on payload, chain, and level objects", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload({
        ...makeValidPayload(),
        extraField: true,
      });
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload({
        ...makeValidPayload(),
        chains: [
          {
            addressKey: "k1",
            addressText: "Lima",
            levels: [{ level: 0, text: "Lima", extra: 1 }],
          },
        ],
      });
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload({
        ...makeValidPayload(),
        chains: [
          {
            addressKey: "k1",
            addressText: "Lima",
            levels: [{ level: 0, text: "Lima" }],
            extra: 1,
          },
        ],
      });
    }).toThrow();
  });

  it("accepts 6 distinct addressColumnIds in their original order", () => {
    const sixCols = [COL_A, COL_B, COL_C, COL_D, COL_E, COL_F];

    expect(
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({ addressColumnIds: sixCols }),
      ).addressColumnIds,
    ).toEqual(sixCols);
  });

  it("rejects empty addressColumnIds", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({ addressColumnIds: [] }),
      );
    }).toThrow();
  });

  it("rejects case-insensitively duplicate addressColumnIds", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          addressColumnIds: [COL_A, COL_A.toUpperCase()],
        }),
      );
    }).toThrow();
  });

  it("rejects more than 6 addressColumnIds", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          addressColumnIds: [COL_A, COL_B, COL_C, COL_D, COL_E, COL_F, COL_G],
        }),
      );
    }).toThrow();
  });

  it("rejects invalid ISO timestamps, missing offsets, and impossible dates", () => {
    const invalidTimestamps = [
      "2026-12-29T05:00:00",
      "2026-02-30T00:00:00Z",
      "2026-02-29T00:00:00Z",
      "not-a-timestamp",
      "2026-12-29T05:00:00.1234567Z",
      "2026-12-29T05:00:00+24:00",
    ];

    invalidTimestamps.forEach((updatedAt) => {
      expect(() => {
        GeocodeDatasetJobParsers.parsePayload(makeValidPayload({ updatedAt }));
      }).toThrow();
    });
  });

  it("rejects null elements inside chains or addressColumnIds", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload({
        ...makeValidPayload(),
        chains: [null],
      });
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload({
        ...makeValidPayload(),
        addressColumnIds: [null],
      });
    }).toThrow();
  });

  it("rejects __proto__ as an extra own key on the payload", () => {
    const withProtoKey = JSON.parse(
      `{"__proto__": {}, ${JSON.stringify(makeValidPayload()).slice(1)}`,
    );

    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(withProtoKey);
    }).toThrow();
  });

  it("rejects non-lowercase countryCode values", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({ countryCode: "PE" }),
      );
    }).toThrow();
  });

  it("rejects invalid language codes", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({ language: "esp" }),
      );
    }).toThrow();
  });

  it("rejects non-UUID binding identifiers", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({ id: "not-a-uuid" }),
      );
    }).toThrow();
  });
});
