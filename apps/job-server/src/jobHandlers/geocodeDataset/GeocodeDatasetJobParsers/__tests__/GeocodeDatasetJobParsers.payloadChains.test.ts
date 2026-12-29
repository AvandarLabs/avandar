import { makeValidPayload } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/__tests__/GeocodeDatasetJobParsers.fixtures";
import { GeocodeDatasetJobParsers } from "@job-server/jobHandlers/geocodeDataset/GeocodeDatasetJobParsers/GeocodeDatasetJobParsers";
/**
 * Unit tests for `GeocodeDatasetJobParsers.parsePayload` chain validation,
 * covering chain counts, UTF-8 byte limits, blank text, and level ordering.
 */
import { describe, expect, it } from "vitest";

describe("GeocodeDatasetJobParsers.parsePayload", () => {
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

  it("rejects ASCII whitespace-only addressKey, addressText, and level text", () => {
    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "\t\r\n\v\f ",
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
              addressText: "\t\r\n\v\f ",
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
              levels: [{ level: 0, text: "\t\r\n\v\f " }],
            },
          ],
        }),
      );
    }).toThrow();
  });

  it("preserves non-breaking space U+00A0 verbatim as non-blank chain text", () => {
    const nbspChain = {
      addressKey: "\u00A0",
      addressText: "\u00A0",
      levels: [{ level: 0, text: "\u00A0" }],
    };

    const parsed = GeocodeDatasetJobParsers.parsePayload(
      makeValidPayload({ chains: [nbspChain] }),
    );

    expect(parsed.chains).toEqual([nbspChain]);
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

  it("accepts a 2,000-byte key with 2,500-byte addressText and suffixed level text", () => {
    const encoder = new TextEncoder();
    const countrySuffix = ", United States Minor Outlying Islands";
    const exactKey = "é".repeat(1_000);
    const exactAddressText = "é".repeat(1_250);
    const exactLevelText = `${"é".repeat(1_231)}${countrySuffix}`;

    expect(encoder.encode(exactKey).byteLength).toBe(2_000);
    expect(encoder.encode(exactAddressText).byteLength).toBe(2_500);
    expect(encoder.encode(exactLevelText).byteLength).toBe(2_500);

    const parsed = GeocodeDatasetJobParsers.parsePayload(
      makeValidPayload({
        chains: [
          {
            addressKey: exactKey,
            addressText: exactAddressText,
            levels: [{ level: 0, text: exactLevelText }],
          },
        ],
      }),
    );

    expect(parsed.chains[0]?.addressText).toBe(exactAddressText);
    expect(parsed.chains[0]?.levels[0]?.text).toBe(exactLevelText);
  });

  it("rejects addressText or level text exceeding 2,500 UTF-8 bytes", () => {
    const tooLongAddressText = `${"é".repeat(1_250)}a`;
    const tooLongLevelText = `${"é".repeat(1_231)}, United States Minor Outlying Islandsa`;

    expect(new TextEncoder().encode(tooLongAddressText).byteLength).toBe(2_501);
    expect(new TextEncoder().encode(tooLongLevelText).byteLength).toBe(2_501);

    expect(() => {
      GeocodeDatasetJobParsers.parsePayload(
        makeValidPayload({
          chains: [
            {
              addressKey: "k1",
              addressText: tooLongAddressText,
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
              levels: [{ level: 0, text: tooLongLevelText }],
            },
          ],
        }),
      );
    }).toThrow();
  });
});
