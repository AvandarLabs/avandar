import { describe, expect, it } from "vitest";
import { getRefusalFromGeocodeChains } from "$/utils/geocoding/getRefusalFromGeocodeChains/getRefusalFromGeocodeChains.ts";
import type { GeocodeChain } from "$/utils/geocoding/geocoding.types.ts";

function _makeChain(
  overrides: Readonly<Partial<Record<keyof GeocodeChain, unknown>>> = {},
): Record<string, unknown> {
  return {
    addressKey: "calle falsa 123, lima",
    addressText: "Calle Falsa 123, Lima",
    levels: [
      { level: 0, text: "Calle Falsa 123, Lima, Peru" },
      { level: 1, text: "Lima, Peru" },
    ],
    ...overrides,
  };
}

function _makeChains(count: number): Array<Record<string, unknown>> {
  return Array.from({ length: count }, (_unused, index) => {
    return _makeChain({ addressKey: `key ${index}` });
  });
}

describe("getRefusalFromGeocodeChains", () => {
  it("accepts one to three increasing levels, including a first level above zero", () => {
    expect(
      getRefusalFromGeocodeChains([
        _makeChain(),
        _makeChain({ addressKey: "b", levels: [{ level: 2, text: "Lima" }] }),
        _makeChain({
          addressKey: "c",
          levels: [
            { level: 0, text: "x" },
            { level: 1, text: "y" },
            { level: 2, text: "z" },
          ],
        }),
      ]),
    ).toBeUndefined();
  });

  it("accepts a key of 2,000 UTF-8 bytes and refuses one byte more", () => {
    const longestKey = "é".repeat(1_000);

    expect(
      getRefusalFromGeocodeChains([_makeChain({ addressKey: longestKey })]),
    ).toBeUndefined();
    expect(
      getRefusalFromGeocodeChains([
        _makeChain({ addressKey: `${longestKey}a` }),
      ]),
    ).toBe("chains_invalid");
  });

  it("accepts an address text of 2,500 UTF-8 bytes and refuses one byte more", () => {
    const longestText = "é".repeat(1_250);

    expect(
      getRefusalFromGeocodeChains([_makeChain({ addressText: longestText })]),
    ).toBeUndefined();
    expect(
      getRefusalFromGeocodeChains([
        _makeChain({ addressText: `${longestText}a` }),
      ]),
    ).toBe("chains_invalid");
  });

  it.each([0, 1, 2])(
    "limits the text at position %i to 2,500 UTF-8 bytes, country included",
    (position) => {
      const country = ", Perú";
      const countryBytes = new TextEncoder().encode(country).byteLength;
      const longestText = `${"a".repeat(2_500 - countryBytes)}${country}`;
      const makeLevels = (text: string) => {
        return ["x", "y", "z"].map((shortText, level) => {
          return { level, text: level === position ? text : shortText };
        });
      };

      expect(
        getRefusalFromGeocodeChains([
          _makeChain({ levels: makeLevels(longestText) }),
        ]),
      ).toBeUndefined();
      expect(
        getRefusalFromGeocodeChains([
          _makeChain({ levels: makeLevels(`a${longestText}`) }),
        ]),
      ).toBe("chains_invalid");
    },
  );

  it("accepts 10,000 chains and refuses 10,001 as too many", () => {
    expect(getRefusalFromGeocodeChains(_makeChains(10_000))).toBeUndefined();
    expect(getRefusalFromGeocodeChains(_makeChains(10_001))).toBe(
      "too_many_addresses",
    );
  });

  it("refuses the whole selection when only its last chain is invalid", () => {
    expect(
      getRefusalFromGeocodeChains([
        ..._makeChains(3),
        _makeChain({ addressText: " " }),
      ]),
    ).toBe("chains_invalid");
  });

  it("treats keys that differ only by a leading byte order mark as distinct", () => {
    expect(
      getRefusalFromGeocodeChains([
        _makeChain({ addressKey: "lima" }),
        _makeChain({ addressKey: "\uFEFFlima" }),
      ]),
    ).toBeUndefined();
  });

  it.each([
    { label: "no list", chains: undefined },
    { label: "zero chains", chains: [] },
    { label: "a chain that is not an object", chains: ["text"] },
    { label: "duplicate keys", chains: [_makeChain(), _makeChain()] },
    {
      label: "an extra chain field",
      chains: [{ ..._makeChain(), rowCount: 2 }],
    },
    {
      label: "a missing chain field",
      chains: [{ addressKey: "a", levels: [{ level: 0, text: "a" }] }],
    },
    {
      label: "a key that is not text",
      chains: [_makeChain({ addressKey: 4 })],
    },
    { label: "an empty key", chains: [_makeChain({ addressKey: "" })] },
    {
      label: "a key of only a byte order mark",
      chains: [_makeChain({ addressKey: "\uFEFF" })],
    },
    {
      label: "a blank address text",
      chains: [_makeChain({ addressText: "\t \u00A0" })],
    },
    { label: "empty levels", chains: [_makeChain({ levels: [] })] },
    {
      label: "four levels",
      chains: [
        _makeChain({
          levels: [0, 1, 2, 3].map((level) => {
            return { level, text: `text ${level}` };
          }),
        }),
      ],
    },
    {
      label: "a level above two",
      chains: [_makeChain({ levels: [{ level: 3, text: "a" }] })],
    },
    {
      label: "a fractional level",
      chains: [_makeChain({ levels: [{ level: 0.5, text: "a" }] })],
    },
    {
      label: "a repeated level",
      chains: [
        _makeChain({
          levels: [
            { level: 1, text: "a" },
            { level: 1, text: "b" },
          ],
        }),
      ],
    },
    {
      label: "decreasing levels",
      chains: [
        _makeChain({
          levels: [
            { level: 1, text: "a" },
            { level: 0, text: "b" },
          ],
        }),
      ],
    },
    {
      label: "the same text at two levels",
      chains: [
        _makeChain({
          levels: [
            { level: 0, text: "a" },
            { level: 1, text: "a" },
          ],
        }),
      ],
    },
    {
      label: "a blank level text",
      chains: [_makeChain({ levels: [{ level: 0, text: " " }] })],
    },
    {
      label: "a key holding a NUL character",
      chains: [_makeChain({ addressKey: "li\0ma" })],
    },
    {
      label: "an address text holding a NUL character",
      chains: [_makeChain({ addressText: "Lima\0" })],
    },
    {
      label: "a level text holding a NUL character",
      chains: [_makeChain({ levels: [{ level: 0, text: "\0Lima" }] })],
    },
    {
      label: "an extra level field",
      chains: [
        _makeChain({ levels: [{ level: 0, text: "a", confidence: 1 }] }),
      ],
    },
  ])("refuses $label", ({ chains }) => {
    expect(getRefusalFromGeocodeChains(chains)).toBe("chains_invalid");
  });
});
