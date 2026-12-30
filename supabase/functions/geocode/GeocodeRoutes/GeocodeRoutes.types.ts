import type { APITypeDef } from "@sbfn/_shared/MiniServer/api.types.ts";
import type {
  GeocodeCandidate,
  GeocodeSearchInput,
} from "@sbfn/geocode/GeocoderProvider.types.ts";

/** HTTP contract for the address search used by the map's place tool. */
export type GeocodeAPI = APITypeDef<
  "geocode",
  ["/search"],
  {
    /**
     * Up to five address matches for `text`, preferring ones inside
     * `biasBox`, with labels in `lang` when available. A POST so the
     * address never appears in an Avandar URL.
     */
    "/search": {
      POST: {
        body: GeocodeSearchInput;
        returnType: { candidates: GeocodeCandidate[] };
      };
    };
  }
>;
