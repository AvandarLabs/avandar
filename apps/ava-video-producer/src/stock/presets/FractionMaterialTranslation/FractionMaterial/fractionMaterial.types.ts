import type { Input } from "../FractionMaterialTranslation.schema";
import type { FractionState } from "../useFractionState";

/** What every material needs to draw its parts and their fills. */
export type MaterialProps = {
  accent: string;
  fraction: Input["fraction"];
  /** The representation whose material it is. */
  id: string;
  state: FractionState;
};
