/**
 * Unit tests for `GeocodeDatasetJobParsers.parsePayload`, covering strict
 * snapshot validation, ISO timestamps, UTF-8 byte limits, chain levels, and
 * prototype-safe key enforcement.
 */
import { describe, expect, it } from "vitest";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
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

  it("accepts a chain whose levels start at level 2", () => {
    const payload = makeValidPayload({
      chains: [
        {
          addressKey: "lima",
          addressText: "Lima",
          levels: [{ level: 2, text: "Lima" }],
        },
      ],
    });

    expect(GeocodeDatasetJobParsers.parsePayload(payload)).toEqual(payload);
  });

  it("accepts 10,000 unique chains with shared lookup texts", () => {
    const chains = Array.from({ length: 10_000 }, (_, index) => {
      return {
        addressKey: `key-${index}`,
        addressText: "Shared Address",
        levels: [{ level: 0, text: "Shared Address" }],
      };
    });

    const parsed = GeocodeDatasetJobParsers.parsePayload(
      makeValidPayload({ chains }),
    );

    expect(parsed.chains).toHaveLength(10_000);
  });

  it("rejects 10,001 unique chains", () => {
    const chains = Array.from({ length: 10_001 }, (_, index) => {
      return {
        addressKey: `key-${index}`,
        addressText: "Shared Address",
        levels: [{ level: 0, text: "Shared Address" }],
      };
    });

    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(makeValidPayload({ chains }));
    }).toThrow();
  });

  it("accepts an addressKey of exactly 2,000 UTF-8 bytes", () => {
    const exactMaxKey = "é".repeat(1_000);
    expect(new TextEncoder().encode(exactMaxKey).byteLength).toBe(2_000);

    const parsed = GeocodeDatasetJobParsers.parsePayload(
      makeValidPayload({
        chains: [
          {
            addressKey: exactMaxKey,
            addressText: "Lima",
            levels: [{ level: 0, text: "Lima" }],
          },
        ],
      }),
    );

    expect(parsed.chains[0]?.addressKey).toBe(exactMaxKey);
  });

  it("rejects an addressKey of 2,001 UTF-8 bytes", () => {
    const tooLongKey = `${"é".repeat(1_000)}a`;
    expect(new TextEncoder().encode(tooLongKey).byteLength).toBe(2_001);

    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: tooLongKey,
              addressText: "Lima",
              levels: [{ level: 0, text: "Lima" }],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("preserves exact addressKey and text casing and surrounding spaces", () => {
    const payload = makeValidPayload({
      chains: [
        {
          addressKey: "  Mixed Case Key  ",
          addressText: "  Av. Larco 123  ",
          levels: [{ level: 0, text: "  Av. Larco 123  " }],
        },
      ],
    });

    const parsed = GeocodeDatasetJobParsers.parsePayload(payload);

    expect(parsed.chains[0]?.addressKey).toBe("  Mixed Case Key  ");
    expect(parsed.chains[0]?.addressText).toBe("  Av. Larco 123  ");
    expect(parsed.chains[0]?.levels[0]?.text).toBe("  Av. Larco 123  ");
  });

  it("rejects an empty chains array", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(makeValidPayload({ chains: [] }));
    }).toThrow();
  });

  it("rejects non-object payloads", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(null);
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload([]);
    }).toThrow();
  });

  it("rejects whitespace-only addressKey, addressText, and level text", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "\t\n ",
              addressText: "Lima",
              levels: [{ level: 0, text: "Lima" }],
            },
          ],
        }),
      );
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "\t\r\n",
              levels: [{ level: 0, text: "Lima" }],
            },
          ],
        }),
      );
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [{ level: 0, text: " \t\n " }],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects string, fractional, and out-of-range chain levels", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload({
        ...makeValidPayload(),
        chains: [
          {
            addressKey: "k1",
            addressText: "Lima",
            levels: [{ level: "0", text: "Lima" }],
          },
        ],
      });
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [{ level: 0.5, text: "Lima" }],
            },
          ],
        }),
      );
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [{ level: 3, text: "Lima" }],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects non-ascending chain levels", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [
                { level: 1, text: "Miraflores" },
                { level: 1, text: "Lima" },
              ],
            },
          ],
        }),
      );
    }).toThrow();
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [
                { level: 2, text: "Lima" },
                { level: 1, text: "Miraflores" },
              ],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects repeated level texts within a chain", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [
                { level: 0, text: "Lima" },
                { level: 1, text: "Lima" },
              ],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects duplicate addressKeys across chains", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "dup",
              addressText: "Lima",
              levels: [{ level: 0, text: "Lima" }],
            },
            {
              addressKey: "dup",
              addressText: "Cusco",
              levels: [{ level: 0, text: "Cusco" }],
            },
          ],
        }),
      );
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

  it("rejects an empty levels array", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("rejects an oversized levels array with 4 entries", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: "Lima",
              levels: [
                { level: 0, text: "Av. Larco 123" },
                { level: 1, text: "Miraflores" },
                { level: 2, text: "Lima" },
                { level: 3, text: "Peru" },
              ],
            },
          ],
        }),
      );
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
