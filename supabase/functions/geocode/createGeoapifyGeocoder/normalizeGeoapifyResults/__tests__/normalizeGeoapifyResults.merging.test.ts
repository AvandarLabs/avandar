import { BUILDING } from "@sbfn/geocode/createGeoapifyGeocoder/normalizeGeoapifyResults/__tests__/normalizeGeoapifyResultsTestFixtures.ts";
import { normalizeGeoapifyResults } from "@sbfn/geocode/createGeoapifyGeocoder/normalizeGeoapifyResults/normalizeGeoapifyResults.ts";
import { describe, expect, it } from "vitest";

describe("normalizeGeoapifyResults duplicate merging", () => {
  it("merges component spelling variants with NFC, case and whitespace normalization", () => {
    const candidates = normalizeGeoapifyResults({
      results: [
        { ...BUILDING, rank: { confidence: 0.2 } },
        {
          ...BUILDING,
          formatted: "631 Avenida Tomás Valle, Lima",
          street: "  AVENIDA   TOMA\u0301S VALLE ",
          city: " lima",
          rank: { confidence: 0.9 },
        },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return candidate.label;
      }),
    ).toEqual(["631 Avenida Tomás Valle, Lima"]);
  });

  it.each([
    { housenumber: "0631" },
    { street: "Avenida Tomas Valle" },
    { city: "Callao" },
    { result_type: "street" },
    { postcode: "15333" },
    { country_code: "US" },
    { unit: "2B" },
    { name: "Other place" },
    { state: "Callao" },
  ])(
    "preserves conflicting evidence %j even with identical labels",
    (evidence) => {
      const first = {
        ...BUILDING,
        postcode: "15302",
        country_code: "PE",
        unit: "2A",
        place_id: "abc123",
        datasource: { sourcename: "openstreetmap" },
        name: "Some place",
        state: "Lima",
      };
      expect(
        normalizeGeoapifyResults({
          results: [first, { ...first, ...evidence }],
        }),
      ).toHaveLength(2);
    },
  );

  it.each([
    { place_id: "different" },
    { place_id: " abc123 " },
    { datasource: { sourcename: "different" } },
    { place_id: "different", datasource: { sourcename: "different" } },
  ])(
    "merges matching addresses at the same point despite different provider evidence %j",
    (evidence) => {
      const first = {
        ...BUILDING,
        place_id: "abc123",
        datasource: { sourcename: "openstreetmap" },
        rank: { confidence: 0.4 },
      };
      const candidates = normalizeGeoapifyResults({
        results: [
          first,
          { ...first, lon: -77.05629, rank: { confidence: 0.75 } },
          { ...first, ...evidence, rank: { confidence: 0.9 } },
        ],
      });
      // The merged match keeps the first slot and takes the best confidence.
      expect(
        candidates.map((candidate) => {
          return candidate.confidence;
        }),
      ).toEqual([0.9, 0.75]);
    },
  );

  it("merges sparse matches with different IDs only when their labels are equal", () => {
    const point = { lat: -12.01, lon: -77.06565 };
    const candidates = normalizeGeoapifyResults({
      results: [
        { ...point, formatted: "Name one", place_id: "first" },
        { ...point, formatted: " name  ONE ", place_id: "second" },
        { ...point, formatted: "Name two", place_id: "third" },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return candidate.providerId;
      }),
    ).toEqual(["first", "third"]);
  });

  it.each([{ unit: "2B" }, { postcode: "15333" }, { name: "Other place" }])(
    "does not bridge conflicting evidence %j through a sparse match with another ID",
    (evidence) => {
      const first = {
        ...BUILDING,
        unit: "2A",
        postcode: "15302",
        name: "Some place",
        place_id: "first",
        rank: { confidence: 0.2 },
      };
      const candidates = normalizeGeoapifyResults({
        results: [
          first,
          { ...BUILDING, place_id: "sparse", rank: { confidence: 0.9 } },
          {
            ...first,
            ...evidence,
            place_id: "third",
            rank: { confidence: 0.4 },
          },
        ],
      });
      expect(
        candidates.map((candidate) => {
          return candidate.providerId;
        }),
      ).toEqual(["sparse", "third"]);
    },
  );

  it("recognizes the same feature ID at the same point without address components", () => {
    const point = { lat: -12.01, lon: -77.06565, place_id: "abc123" };
    const candidates = normalizeGeoapifyResults({
      results: [
        { ...point, formatted: "Name one", rank: { confidence: 0.5 } },
        { ...point, formatted: "Name two", rank: { confidence: 0.9 } },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return candidate.label;
      }),
    ).toEqual(["Name two"]);
  });

  it("requires identical full labels for sparse matches without an ID", () => {
    const point = { lat: -12.01, lon: -77.06565 };
    const candidates = normalizeGeoapifyResults({
      results: [
        { ...point, formatted: "Name one" },
        { ...point, formatted: " name  ONE ", rank: { confidence: 0.8 } },
        { ...point, formatted: "Name two" },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return [candidate.label.trim(), candidate.confidence];
      }),
    ).toEqual([
      ["name  ONE", 0.8],
      ["Name two", 0],
    ]);
  });

  it("keeps the best duplicate in the first group slot", () => {
    const building = { ...BUILDING, rank: { confidence: 0.75 } };
    expect(
      normalizeGeoapifyResults({
        results: [
          building,
          { ...building, lon: -77.05629 },
          { ...building, rank: { confidence: 0.9 } },
        ],
      }).map((point) => {
        return point.confidence;
      }),
    ).toEqual([0.9, 0.75]);
  });

  it("preserves conflicting units at one entrance", () => {
    expect(
      normalizeGeoapifyResults({
        results: [
          { ...BUILDING, unit: "2A" },
          { ...BUILDING, unit: "2B" },
          BUILDING,
        ],
      }).map((point) => {
        return point.unit;
      }),
    ).toEqual(["2A", "2B"]);
  });

  it("prefers a reported zero over missing confidence", () => {
    expect(
      normalizeGeoapifyResults({
        results: [BUILDING, { ...BUILDING, rank: { confidence: 0 } }],
      }).map((point) => {
        return [point.confidence, point.hasConfidence];
      }),
    ).toEqual([[0, true]]);
  });

  it("does not bridge contradictory group members through missing unit evidence", () => {
    const candidates = normalizeGeoapifyResults({
      results: [
        { ...BUILDING, unit: "2A", rank: { confidence: 0.2 } },
        { ...BUILDING, rank: { confidence: 0.9 } },
        { ...BUILDING, unit: "2B", rank: { confidence: 0.4 } },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return candidate.confidence;
      }),
    ).toEqual([0.9, 0.4]);
  });

  it("keeps the first representative on equal known confidence", () => {
    const candidates = normalizeGeoapifyResults({
      results: [
        { ...BUILDING, rank: { confidence: 0.75 } },
        {
          ...BUILDING,
          formatted: "Different label",
          rank: { confidence: 0.75 },
        },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return candidate.label;
      }),
    ).toEqual(["Avenida Tomás Valle 631, Lima, Perú"]);
  });
});
