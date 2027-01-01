import { BUILDING } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeocodeCandidatesFromGeoapifyResults/__tests__/makeGeocodeCandidatesFromGeoapifyResultsTestFixtures.ts";
import { makeGeocodeCandidatesFromGeoapifyResults } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeocodeCandidatesFromGeoapifyResults/makeGeocodeCandidatesFromGeoapifyResults.ts";
import { describe, expect, it } from "vitest";

describe("makeGeocodeCandidatesFromGeoapifyResults", () => {
  it("retains address, provider and independent rank evidence", () => {
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        {
          ...BUILDING,
          street: " Avenida Tomás Valle ",
          country_code: "PE",
          unit: "2A",
          district: "San Martín de Porres",
          postcode: "01533",
          rank: {
            confidence: 0.75,
            confidence_building_level: 0.3,
            confidence_street_level: 0.9,
            confidence_city_level: 1,
            match_type: "full_match",
          },
          datasource: {
            sourcename: "openstreetmap",
            attribution: "© OpenStreetMap contributors",
          },
          place_id: " abc123 ",
        },
      ],
    });
    expect(candidates).toEqual([
      {
        label: "Avenida Tomás Valle 631, Lima, Perú",
        latitude: -12.01,
        longitude: -77.06565,
        confidence: 0.75,
        hasConfidence: true,
        precision: "building",
        resultType: "building",
        matchType: "full_match",
        countryCode: "pe",
        street: "Avenida Tomás Valle",
        houseNumber: "631",
        unit: "2A",
        locality: "Lima",
        district: "San Martín de Porres",
        postcode: "01533",
        source: "openstreetmap",
        attribution: "© OpenStreetMap contributors",
        providerId: " abc123 ",
        buildingConfidence: 0.3,
        streetConfidence: 0.9,
        cityConfidence: 1,
      },
    ]);
  });

  it.each([
    ["building", "building"],
    ["amenity", "place"],
    ["street", "street"],
    ["district", "district"],
    ["suburb", "district"],
    ["city", "city"],
    ["county", "region"],
    ["state", "region"],
    ["postcode", "postcode"],
    ["country", "country"],
    ["future", "unknown"],
    [undefined, "unknown"],
  ])("reports precision %s as %s", (resultType, expected) => {
    const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [{ ...BUILDING, result_type: resultType }],
    });
    expect(candidate!.precision).toBe(expected);
  });

  it.each([
    ["match_by_building", "building"],
    ["match_by_street", "street"],
    ["match_by_postcode", "postcode"],
    ["match_by_city_or_district", "city"],
    ["match_by_city_or_disrict", "city"],
    ["match_by_country_or_state", "country"],
    ["inner_part", "building"],
    ["future", "building"],
  ])("limits a building candidate with %s to %s", (matchType, expected) => {
    const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        { ...BUILDING, rank: { match_type: matchType, confidence: 1 } },
      ],
    });
    expect(candidate).toMatchObject({ precision: expected, matchType });
  });

  it.each([
    ["district", "match_by_city_or_district", "district"],
    ["state", "match_by_country_or_state", "region"],
  ])(
    "retains the returned %s precision within match level %s",
    (resultType, matchType, precision) => {
      const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
        results: [
          {
            ...BUILDING,
            result_type: resultType,
            rank: { match_type: matchType },
          },
        ],
      });
      expect(candidate!.precision).toBe(precision);
    },
  );

  it("preserves raw county resultType while keeping edge precision as region", () => {
    const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [{ ...BUILDING, result_type: "county" }],
    });
    expect(candidate!.resultType).toBe("county");
    expect(candidate!.precision).toBe("region");
  });

  it.each(["custom_poi-2", "a".repeat(64)])(
    "preserves valid unknown identifier %s in resultType while precision stays unknown",
    (rawType) => {
      const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
        results: [{ ...BUILDING, result_type: rawType }],
      });
      expect(candidate!.resultType).toBe(rawType);
      expect(candidate!.precision).toBe("unknown");
    },
  );

  it.each([
    "city center",
    "city/district",
    "city.name",
    "a".repeat(65),
    "   ",
    "",
    123,
  ])("omits malformed result_type %j from resultType", (rawType) => {
    const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        { ...BUILDING, result_type: rawType, rank: { confidence: 0.6 } },
      ],
    });
    expect(candidate!.resultType).toBeUndefined();
    expect(candidate!.precision).toBe("unknown");
    expect(candidate!.hasConfidence).toBe(true);
  });

  it("cannot infer building precision from a match type or score alone", () => {
    const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        {
          ...BUILDING,
          result_type: undefined,
          rank: { match_type: "match_by_building", confidence: 1 },
        },
      ],
    });
    expect(candidate!.precision).toBe("unknown");
  });

  it("keeps available fields despite malformed optional metadata", () => {
    const [candidate] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        {
          ...BUILDING,
          result_type: { future: true },
          suburb: "San Martín de Porres",
          unit: null,
          place_id: "   ",
          country_code: 22,
          rank: {
            confidence: -1,
            confidence_city_level: 0,
            confidence_street_level: "bad",
            confidence_building_level: 2,
            match_type: {},
          },
          datasource: { sourcename: "other", attribution: [] },
        },
      ],
    });
    expect(candidate).toEqual({
      label: "Avenida Tomás Valle 631, Lima, Perú",
      latitude: -12.01,
      longitude: -77.06565,
      precision: "unknown",
      confidence: 0,
      hasConfidence: false,
      street: "Avenida Tomás Valle",
      houseNumber: "631",
      locality: "Lima",
      district: "San Martín de Porres",
      source: "other",
      cityConfidence: 0,
    });
  });

  it("does not promote a street fallback to a building", () => {
    const [street] = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        {
          ...BUILDING,
          result_type: "street",
          rank: { confidence: 1, match_type: "full_match" },
        },
      ],
    });
    expect(street!.precision).toBe("street");
  });

  it("caps at five after grouping in the original order", () => {
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        BUILDING,
        BUILDING,
        ...[1, 2, 3, 4, 5].map((offset) => {
          return {
            ...BUILDING,
            lon: -77 + offset,
          };
        }),
        { ...BUILDING, rank: { confidence: 0.95 } },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return [candidate.longitude, candidate.confidence];
      }),
    ).toEqual([
      [-77.06565, 0.95],
      [-76, 0],
      [-75, 0],
      [-74, 0],
      [-73, 0],
    ]);
  });

  it("discards nonfinite coordinates and blank labels without losing valid zero coordinates", () => {
    const candidates = makeGeocodeCandidatesFromGeoapifyResults({
      results: [
        null,
        { ...BUILDING, lat: Number.NaN },
        { ...BUILDING, lon: Number.POSITIVE_INFINITY },
        { ...BUILDING, formatted: "   " },
        { ...BUILDING, lat: 0, lon: 0 },
      ],
    });
    expect(
      candidates.map((candidate) => {
        return [candidate.latitude, candidate.longitude];
      }),
    ).toEqual([[0, 0]]);
  });

  it.each([
    null,
    {},
    { results: "x" },
    { results: [null, { formatted: "secret address" }] },
  ])("rejects a malformed payload with a fixed parse failure", (body) => {
    expect(() => {
      return makeGeocodeCandidatesFromGeoapifyResults(body);
    }).toThrow("The address search provider sent an unexpected response.");
  });
});
