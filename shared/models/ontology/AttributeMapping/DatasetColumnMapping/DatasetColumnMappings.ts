import { registry } from "@avandar/utils";
import type { ValuePickerRuleType } from "$/models/ontology/AttributeMapping/DatasetColumnMapping/DatasetColumnMapping.types.ts";

/** Shared dataset column mappings configuration. */
export const DatasetColumnMappings = {
  /** Value picker types exposed by `DatasetColumnMappings`. */
  ValuePickerTypes: registry<ValuePickerRuleType>().keys(
    "most_frequent",
    "first",
    "sum",
    "avg",
    "count",
    "max",
    "min",
  ),

  /** Value picker metadata exposed by `DatasetColumnMappings`. */
  ValuePickerMetadata: {
    most_frequent: {
      type: "most_frequent",
      displayName: "Most frequent",
    },
    first: {
      type: "first",
      displayName: "First",
    },
    sum: {
      type: "sum",
      displayName: "Sum",
    },
    avg: {
      type: "avg",
      displayName: "Average",
    },
    count: {
      type: "count",
      displayName: "Count",
    },
    max: {
      type: "max",
      displayName: "Max",
    },
    min: {
      type: "min",
      displayName: "Min",
    },
  } as const satisfies {
    [TRule in ValuePickerRuleType]: {
      type: TRule;
      displayName: string;
    };
  },
};
