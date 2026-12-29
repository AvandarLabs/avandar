import { MAX_CANDIDATES } from "@sbfn/geocode/createGeoapifyGeocoder/makeGeoapifySearchParamsFromGeocodeSearchInput/makeGeoapifySearchParamsFromGeocodeSearchInput.ts";
import { z } from "zod";
import type {
  GeocodeCandidate,
  GeocodePrecision,
} from "@sbfn/geocode/GeocoderProvider.types.ts";

const OptionalTextSchema = z.string().trim().min(1).optional().catch(undefined);
const OptionalScoreSchema = z
  .number()
  .min(0)
  .max(1)
  .optional()
  .catch(undefined);

const GeoapifyResultSchema = z.object({
  formatted: z.string().refine((label) => {
    return label.trim().length > 0;
  }),
  lat: z.number().min(-90).max(90),
  lon: z.number().min(-180).max(180),
  result_type: OptionalTextSchema,
  country_code: OptionalTextSchema,
  street: OptionalTextSchema,
  housenumber: OptionalTextSchema,
  unit: OptionalTextSchema,
  city: OptionalTextSchema,
  district: OptionalTextSchema,
  suburb: OptionalTextSchema,
  postcode: OptionalTextSchema,
  // Identities are opaque. Reject blank values without trimming nonblank IDs.
  place_id: z
    .string()
    .refine((id) => {
      return id.trim().length > 0;
    })
    .optional()
    .catch(undefined),
  name: OptionalTextSchema,
  country: OptionalTextSchema,
  state: OptionalTextSchema,
  county: OptionalTextSchema,
  rank: z
    .object({
      confidence: OptionalScoreSchema,
      match_type: OptionalTextSchema,
      confidence_building_level: OptionalScoreSchema,
      confidence_street_level: OptionalScoreSchema,
      confidence_city_level: OptionalScoreSchema,
    })
    .optional()
    .catch(undefined),
  datasource: z
    .object({
      sourcename: OptionalTextSchema,
      attribution: OptionalTextSchema,
    })
    .optional()
    .catch(undefined),
});

type GeoapifyResult = z.infer<typeof GeoapifyResultSchema>;

type NormalizedResult = {
  candidate: GeocodeCandidate;
  result: GeoapifyResult;
};

type ResultPair = {
  first: NormalizedResult;
  second: NormalizedResult;
};

const RESULT_PRECISIONS = new Map<string, GeocodePrecision>([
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
]);

const MATCH_LIMITS = new Map<string, GeocodePrecision>([
  ["match_by_building", "building"],
  ["match_by_street", "street"],
  ["match_by_postcode", "postcode"],
  ["match_by_city_or_district", "city"],
  ["match_by_city_or_disrict", "city"],
  ["match_by_country_or_state", "country"],
]);

const PRECISION_LEVEL: Record<GeocodePrecision, number> = {
  building: 0,
  place: 0,
  street: 1,
  postcode: 2,
  district: 3,
  city: 4,
  region: 5,
  country: 6,
  unknown: 7,
};

const RESULT_TYPE_PATTERN = /^[A-Za-z0-9_-]{1,64}$/;

const PARSE_FAILURE =
  "The address search provider sent an unexpected response.";

function _getPrecision({
  resultType,
  matchType,
}: {
  resultType: string | undefined;
  matchType: string | undefined;
}): GeocodePrecision {
  const precision =
    RESULT_PRECISIONS.get(resultType?.toLowerCase() ?? "") ?? "unknown";
  const matchLimit = MATCH_LIMITS.get(matchType ?? "");
  // These match types include two administrative levels. Retain the returned
  // level when it is already within that range.
  if (
    (matchLimit === "city" && precision === "district") ||
    (matchLimit === "country" && precision === "region")
  ) {
    return precision;
  }
  if (matchLimit && PRECISION_LEVEL[matchLimit] > PRECISION_LEVEL[precision]) {
    return matchLimit;
  }
  return precision;
}

function _toCandidate(result: GeoapifyResult): GeocodeCandidate {
  const { rank, datasource } = result;
  const matchType = rank?.match_type?.toLowerCase();
  const resultType =
    result.result_type !== undefined &&
    RESULT_TYPE_PATTERN.test(result.result_type)
      ? result.result_type
      : undefined;
  return {
    label: result.formatted,
    latitude: result.lat,
    longitude: result.lon,
    confidence: rank?.confidence ?? 0,
    hasConfidence: rank?.confidence !== undefined,
    precision: _getPrecision({ resultType: result.result_type, matchType }),
    resultType,
    matchType,
    countryCode: result.country_code?.toLowerCase(),
    street: result.street,
    houseNumber: result.housenumber,
    unit: result.unit,
    locality: result.city,
    district: result.district ?? result.suburb,
    postcode: result.postcode,
    source: datasource?.sourcename,
    attribution: datasource?.attribution,
    providerId: result.place_id,
    buildingConfidence: rank?.confidence_building_level,
    streetConfidence: rank?.confidence_street_level,
    cityConfidence: rank?.confidence_city_level,
  };
}

function _comparisonText(value: string): string {
  return value.normalize("NFC").toLowerCase().trim().replace(/\s+/gu, " ");
}

function _hasConflict({
  first,
  second,
}: {
  first: string | undefined;
  second: string | undefined;
}): boolean {
  return (
    first !== undefined &&
    second !== undefined &&
    _comparisonText(first) !== _comparisonText(second)
  );
}

function _hasConflictingEvidence({ first, second }: ResultPair): boolean {
  const { candidate: left, result: leftResult } = first;
  const { candidate: right, result: rightResult } = second;
  const hasPrecisionConflict =
    left.precision !== "unknown" &&
    right.precision !== "unknown" &&
    left.precision !== right.precision;
  const candidateFields = [
    "street",
    "houseNumber",
    "unit",
    "locality",
    "countryCode",
    "postcode",
  ] as const;
  // The display district can fall back to suburb. Compare each raw
  // administrative level separately to allow missing evidence.
  const additionalFields = [
    "name",
    "country",
    "state",
    "county",
    "suburb",
    "district",
  ] as const;
  return (
    hasPrecisionConflict ||
    candidateFields.some((field) => {
      return _hasConflict({ first: left[field], second: right[field] });
    }) ||
    additionalFields.some((field) => {
      return _hasConflict({
        first: leftResult[field],
        second: rightResult[field],
      });
    })
  );
}

function _hasAddressIdentity(candidate: GeocodeCandidate): boolean {
  return (
    candidate.street !== undefined &&
    candidate.locality !== undefined &&
    candidate.precision !== undefined &&
    candidate.precision !== "unknown"
  );
}

function _areDuplicates(pair: ResultPair): boolean {
  const {
    first: { candidate: left },
    second: { candidate: right },
  } = pair;
  if (
    left.latitude !== right.latitude ||
    left.longitude !== right.longitude ||
    _hasConflictingEvidence(pair)
  ) {
    return false;
  }
  return (
    (left.providerId !== undefined && left.providerId === right.providerId) ||
    (_hasAddressIdentity(left) && _hasAddressIdentity(right)) ||
    _comparisonText(left.label) === _comparisonText(right.label)
  );
}

/**
 * Converts a Geoapify JSON response into up to five distinct, ranked matches
 * for interactive search or address imports. Throws a fixed error when the
 * response has no valid results array or contains only unusable entries.
 */
export function makeGeocodeCandidatesFromGeoapifyResults(
  body: unknown,
): GeocodeCandidate[] {
  const parsed = z.object({ results: z.array(z.unknown()) }).safeParse(body);
  if (!parsed.success) {
    throw new Error(PARSE_FAILURE);
  }

  const matches = parsed.data.results.flatMap((entry): NormalizedResult[] => {
    const result = GeoapifyResultSchema.safeParse(entry);
    return result.success
      ? [{ result: result.data, candidate: _toCandidate(result.data) }]
      : [];
  });
  if (parsed.data.results.length > 0 && matches.length === 0) {
    throw new Error(PARSE_FAILURE);
  }

  // Keep every group member so missing evidence on a better-scoring result
  // cannot bridge two incompatible matches.
  const groups: NormalizedResult[][] = [];
  matches.forEach((match) => {
    const group = groups.find((members) => {
      return members.every((member) => {
        return _areDuplicates({ first: member, second: match });
      });
    });
    if (group) {
      group.push(match);
    } else {
      groups.push([match]);
    }
  });
  return groups.slice(0, MAX_CANDIDATES).map((group) => {
    const best = group.reduce((bestMatch, match) => {
      return (match.result.rank?.confidence ?? -1) >
        (bestMatch.result.rank?.confidence ?? -1)
        ? match
        : bestMatch;
    });
    return best.candidate;
  });
}
