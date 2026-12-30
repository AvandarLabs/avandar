import { propEq } from "@avandar/utils";
import type { Input } from "./ProseMeasurementLedger.schema";
import type { ProseSemanticRole } from "./ProseSemanticRoles";

/** The words a field takes from the sentence, and the part they are in. */
export type FieldValue = {
  /** Exactly the chosen letters, without blanks around them. */
  text: string;
  /** The place of the part in the sentence. */
  fragmentIndex: number;
};

/** What a field takes from the sentence. */
export function getFieldValue({
  input: { fragments },
  role,
}: Readonly<{ input: Input; role: ProseSemanticRole }>): FieldValue {
  const fragmentIndex = fragments.findIndex(propEq("role", role));
  const { text, contentStart, contentEnd } = fragments[fragmentIndex];
  return { text: text.slice(contentStart, contentEnd).trim(), fragmentIndex };
}
