/* oxlint-disable typescript/no-namespace, import/export */
import type { ValuePickerRuleType } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types.ts";

export { ValuePickerRuleModule as ValuePickerRule } from "$/models/ontology/ValuePickerRule/ValuePickerRuleModule/ValuePickerRuleModule.ts";

/** Value picker rule available to value picker rule callers. */
export namespace ValuePickerRule {
  /** One of the rules that reduce a field's rows to one value. */
  export type T = ValuePickerRuleType;
}
