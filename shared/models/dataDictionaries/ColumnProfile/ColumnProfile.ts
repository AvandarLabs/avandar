import type {
  ColumnMatchBand,
  ColumnMatchProfile,
  ColumnMatchScore,
  ColumnProfileT,
  ColumnProfileValue,
} from "$/models/dataDictionaries/ColumnProfile/ColumnProfile.types.ts";
/* oxlint-disable typescript/no-namespace, import/export */
import type { NameScorer as NameScorerT } from "$/models/dataDictionaries/ColumnProfile/ColumnProfileModule/columnNameHelpers.ts";

export { ColumnProfileModule as ColumnProfile } from "$/models/dataDictionaries/ColumnProfile/ColumnProfileModule/ColumnProfileModule.ts";

/** Public namespace for column profiles and the scores between them. */
export namespace ColumnProfile {
  /** Public type for t. */
  export type T = ColumnProfileT;
  /** Public type for value. */
  export type Value = ColumnProfileValue;
  /** Public type for match score. */
  export type MatchScore = ColumnMatchScore;
  /** Public type for match band. */
  export type MatchBand = ColumnMatchBand;
  /** Public type for match profile. */
  export type MatchProfile = ColumnMatchProfile;
  /** Public type for name scorer. */
  export type NameScorer = NameScorerT;
}
