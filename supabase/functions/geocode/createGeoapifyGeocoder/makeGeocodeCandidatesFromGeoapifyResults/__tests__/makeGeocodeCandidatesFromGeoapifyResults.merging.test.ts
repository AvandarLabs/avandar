import { prop } from "@avandar/utils";
import { BUILDING } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeocodeCandidatesFromGeoapifyResults/__tests__/makeGeocodeCandidatesFromGeoapifyResultsTestFixtures.ts";
import { makeGeocodeCandidatesFromGeoapifyResults } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeocodeCandidatesFromGeoapifyResults/makeGeocodeCandidatesFromGeoapifyResults.ts";
import { describe, expect, it } from "vitest";

describe("makeGeocodeCandidatesFromGeoapifyResults duplicate merging", () => {
  it("merges component spelling variants with NFC, case and whitespace normalization", () => {
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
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
    expect(candidates.map(prop("label"))).toEqual([
      "631 Avenida Tomás Valle, Lima",
    ]);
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
        makeGeocodeCandidatesFromGeoapifyResults({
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
      const candidates = makeGeocodeCandidatesFromGeoapifyResults({
        results: [
          first,
          { ...first, lon: -77.05629, rank: { confidence: 0.75 } },
          { ...first, ...evidence, rank: { confidence: 0.9 } },
        ],
      });
      // The merged match keeps the first slot and takes the best confidence.
      expect(candidates.map(prop("confidence"))).toEqual([0.9, 0.75]);
    },
  );

  it("merges sparse matches with different IDs only when their labels are equal", () => {
    const point = { lat: -12.01, lon: -77.06565 };
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        { ...point, formatted: "Name one", place_id: "first" },
        { ...point, formatted: " name  ONE ", place_id: "second" },
        { ...point, formatted: "Name two", place_id: "third" },
      ],
    });
    expect(candidates.map(prop("providerId"))).toEqual(["first", "third"]);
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
      const candidates = makeGeocodeCandidatesFromGeoapifyResults({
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
      expect(candidates.map(prop("providerId"))).toEqual(["sparse", "third"]);
    },
  );

  it("recognizes the same feature ID at the same point without address components", () => {
    const point = { lat: -12.01, lon: -77.06565, place_id: "abc123" };
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        { ...point, formatted: "Name one", rank: { confidence: 0.5 } },
        { ...point, formatted: "Name two", rank: { confidence: 0.9 } },
      ],
    });
    expect(candidates.map(prop("label"))).toEqual(["Name two"]);
  });

  it("requires identical full labels for sparse matches without an ID", () => {
    const point = { lat: -12.01, lon: -77.06565 };
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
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
      makeGeocodeCandidatesFromGeoapifyResults({
        results: [
          building,
          { ...building, lon: -77.05629 },
          { ...building, rank: { confidence: 0.9 } },
        ],
      }).map(prop("confidence")),
    ).toEqual([0.9, 0.75]);
  });

  it("preserves conflicting units at one entrance", () => {
    expect(
      makeGeocodeCandidatesFromGeoapifyResults({
        results: [
          { ...BUILDING, unit: "2A" },
          { ...BUILDING, unit: "2B" },
          BUILDING,
        ],
      }).map(prop("unit")),
    ).toEqual(["2A", "2B"]);
  });

  it("prefers a reported zero over missing confidence", () => {
    expect(
      makeGeocodeCandidatesFromGeoapifyResults({
        results: [BUILDING, { ...BUILDING, rank: { confidence: 0 } }],
      }).map((point) => {
        return [point.confidence, point.hasConfidence];
      }),
    ).toEqual([[0, true]]);
  });

  it("does not bridge contradictory group members through missing unit evidence", () => {
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        { ...BUILDING, unit: "2A", rank: { confidence: 0.2 } },
        { ...BUILDING, rank: { confidence: 0.9 } },
        { ...BUILDING, unit: "2B", rank: { confidence: 0.4 } },
      ],
    });
    expect(candidates.map(prop("confidence"))).toEqual([0.9, 0.4]);
  });

  it("keeps the first representative on equal known confidence", () => {
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        { ...BUILDING, rank: { confidence: 0.75 } },
        {
          ...BUILDING,
          formatted: "Different label",
          rank: { confidence: 0.75 },
        },
      ],
    });
    expect(candidates.map(prop("label"))).toEqual([
      "Avenida Tomás Valle 631, Lima, Perú",
    ]);
  });

  it("keeps the higher-ranked winner's own resultType without copying from a losing duplicate", () => {
    const point = { lat: -12.01, lon: -77.06565, place_id: "same-place" };
    const [winnerWithoutType] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        {
          ...point,
          formatted: "Avenida Tomás Valle 631, Lima",
          result_type: "building",
          rank: { confidence: 0.4 },
        },
        {
          ...point,
          formatted: "Avenida Tomás Valle 631, Lima",
          rank: { confidence: 0.9 },
        },
      ],
    });
    expect(winnerWithoutType!.resultType).toBeUndefined();
    expect(winnerWithoutType!.precision).toBe("unknown");

    const [winnerWithCounty] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        {
          ...point,
          formatted: "Lima, Perú",
          result_type: "state",
          rank: { confidence: 0.5 },
        },
        {
          ...point,
          formatted: "Lima, Perú",
          result_type: "county",
          rank: { confidence: 0.8 },
        },
      ],
    });
    expect(winnerWithCounty!.resultType).toBe("county");
    expect(winnerWithCounty!.precision).toBe("region");
  });
});
