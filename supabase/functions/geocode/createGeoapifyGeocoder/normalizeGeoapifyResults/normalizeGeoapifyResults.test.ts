import { normalizeGeoapifyResults } from "@sbfn/geocode/createGeoapifyGeocoder/normalizeGeoapifyResults/normalizeGeoapifyResults.ts";
import { describe, expect, it } from "vitest";

const BUILDING = {
  formatted: "Avenida Tomás Valle 631, Lima, Perú",
  lat: -12.01,
  lon: -77.06565,
  street: "Avenida Tomás Valle",
  housenumber: "631",
  city: "Lima",
  result_type: "building",
};

describe("normalizeGeoapifyResults", () => {
  it("retains address, provider and independent rank evidence", () => {
    const candidates = normalizeGeoapifyResults({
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
    const [candidate] = normalizeGeoapifyResults({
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
    const [candidate] = normalizeGeoapifyResults({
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
      const [candidate] = normalizeGeoapifyResults({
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

  it("cannot infer building precision from a match type or score alone", () => {
    const [candidate] = normalizeGeoapifyResults({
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
    const [candidate] = normalizeGeoapifyResults({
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

  it("does not promote a street fallback to a building", () => {
    const [street] = normalizeGeoapifyResults({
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

  it("caps at five after grouping in the original order", () => {
    const candidates = normalizeGeoapifyResults({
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
    const candidates = normalizeGeoapifyResults({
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
      return normalizeGeoapifyResults(body);
    }).toThrow("The address search provider sent an unexpected response.");
  });
});
