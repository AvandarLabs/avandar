/** Where a stand-in match points, and how sure it says it is. */
export type StubPlace = Readonly<{
  latitude: number;
  longitude: number;
  confidence: number;
  resultType: "building" | "city";
}>;

const LANTERN = {
  latitude: 40.25,
  longitude: -3.75,
  confidence: 0.9,
  resultType: "building",
} as const;

/**
 * Every text the fixture CSV can be looked up as, in Spain and in English.
 * The two weak street matches sit below the confidence a full address needs.
 */
export const STUB_PLACES: Readonly<Record<string, StubPlace>> = {
  "1 Lantern Walk, Northfield, Spain": LANTERN,
  "7 Copper Lane, Northfield, Spain": {
    ...LANTERN,
    latitude: 40.75,
    longitude: -3.25,
  },
  "99 Missing Alley, Eastbrook, Spain": { ...LANTERN, confidence: 0.2 },
  "Eastbrook, Spain": {
    latitude: 39.75,
    longitude: -2.75,
    confidence: 0.9,
    resultType: "city",
  },
  "3 Orphan Path, Spain": { ...LANTERN, confidence: 0.2 },
  "Westmoor, Spain": {
    latitude: 39.25,
    longitude: -4.25,
    confidence: 0.9,
    resultType: "city",
  },
  "5 Glass Court, Southgate, Spain": {
    ...LANTERN,
    latitude: 41.25,
    longitude: -4.75,
  },
};

/** The stand-in's place for `text`. Throws for a text the CSV cannot make. */
export function getStubPlace(text: string): StubPlace {
  const place = STUB_PLACES[text];
  if (place === undefined) {
    // The text is left out, because a lookup text is an address.
    throw new Error("The stand-in was asked for a text it does not know");
  }
  return place;
}

/** One flat row of a Geoapify batch result, matched to `text`. */
export function makeStubBatchRowFromText(text: string): object {
  const place = getStubPlace(text);
  return {
    query: { text },
    lat: place.latitude,
    lon: place.longitude,
    formatted: "Example",
    result_type: place.resultType,
    rank: { confidence: place.confidence },
  };
}

/** The `geocode/search` function's candidate for `text`. */
export function makeStubCandidateFromText(text: string): object {
  const place = getStubPlace(text);
  return {
    label: "Example",
    latitude: place.latitude,
    longitude: place.longitude,
    confidence: place.confidence,
    hasConfidence: true,
    resultType: place.resultType,
  };
}
