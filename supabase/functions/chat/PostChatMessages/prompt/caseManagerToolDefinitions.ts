import { prop } from "@avandar/utils";
import { MAX_PROPOSED_STATUSES } from "@sbfn/chat/PostChatMessages/parsing/parseProposedCaseStatuses.ts";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute.ts";
import { ConceptStatus } from "$/models/ontology/ConceptStatus/ConceptStatus.ts";

/** OpenRouter tool definition for proposing an editable case-type draft. */
export const PROPOSE_CASE_TYPE_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "proposeCaseType",
      description:
        "Propose ONE fully prefilled case type (concept) draft for the user to review and tweak in an editable card. A case type is a semantic record assembled from whichever datasets hold its fields, so pull columns from EVERY dataset that contributes, not just one. Fill in every field with your best guess: name, description, the source datasets with their join keys, the label column, one attribute per relevant column with a sensible value picker, and any manual-entry attributes worth offering. Copy dataset and column ids verbatim from the catalog. Nothing is saved until the user confirms the card, so prefer proposing a complete draft over asking more questions.",
      parameters: {
        type: "object",
        properties: {
          name: {
            type: "string",
            description: "Singular, human-readable case type name.",
          },
          description: {
            type: "string",
            description: "One sentence describing what one case represents.",
          },
          allowManualCreation: {
            type: "boolean",
            description:
              "Whether users may create cases by hand as well as from the datasets.",
          },
          sourceDatasets: {
            type: "array",
            minItems: 1,
            description:
              "Every dataset this case type draws columns from. Include a dataset whenever it holds a field the case type needs; joining pieces of several datasets into one record is the normal case, not the exception.",
            items: {
              type: "object",
              properties: {
                datasetId: {
                  type: "string",
                  description: "Catalog dataset id, copied verbatim.",
                },
                primaryKeyColumnId: {
                  type: "string",
                  description:
                    "Column in THIS dataset holding the shared entity key. The key columns across all source datasets must identify the same real-world thing by the same values (for example a FIPS code in both), because rows are matched to a case by comparing these columns. Pick columns whose names and types line up; if no column in a dataset carries the shared key, leave that dataset out entirely.",
                },
              },
              required: ["datasetId", "primaryKeyColumnId"],
              additionalProperties: false,
            },
          },
          labelColumnId: {
            type: "string",
            description:
              "Column id whose value names each case in the UI. Must be one of `attributes`.",
          },
          attributes: {
            type: "array",
            description:
              "One entry per dataset column worth mapping, across all source datasets. Preselect the useful ones with isIncluded true and offer marginal ones with isIncluded false.",
            items: {
              type: "object",
              properties: {
                datasetId: {
                  type: "string",
                  description:
                    "Which source dataset this column comes from. Must be one of `sourceDatasets`.",
                },
                columnId: {
                  type: "string",
                  description: "Catalog column id, copied verbatim.",
                },
                name: {
                  type: "string",
                  description:
                    "Attribute name, humanized from the column name (for example deaths_total to Total deaths). Name it for what it means to the case type, not for which dataset it came from, and keep names unique across datasets.",
                },
                description: { type: "string" },
                isIncluded: {
                  type: "boolean",
                  description: "Whether the card preselects this attribute.",
                },
                valueShape: {
                  type: "string",
                  enum: ["single", "list", "bucketed_list"],
                  description:
                    "single keeps one value per case, chosen by valuePickerRuleType. list keeps every value the case has, in dataset order. Use list only when one case genuinely has several values of this column and each one matters, such as symptoms recorded at several visits. Use bucketed_list for one value per day, week, month, quarter, or year, with bucketGrain and bucketColumnId. Never list the label column or a join key.",
                },
                bucketGrain: {
                  type: "string",
                  enum: ConceptAttribute.BUCKET_GRAINS,
                  description:
                    "Only with valueShape bucketed_list: the period to keep one value for, such as month for a monthly average.",
                },
                bucketColumnId: {
                  type: "string",
                  description:
                    "Only with valueShape bucketed_list: the id of a date or timestamp column in the same dataset, copied verbatim from the catalog, that places each row in a period.",
                },
                valuePickerRuleType: {
                  type: "string",
                  enum: [
                    "most_frequent",
                    "first",
                    "sum",
                    "avg",
                    "count",
                    "max",
                    "min",
                  ],
                  description:
                    "Which value to keep when a dataset holds several rows per case. Use sum or max for cumulative measures, first for dates, most_frequent for categories. sum and avg need a bigint or double column; max and min never apply to a boolean column. For a list, still give the rule the field would use with one value, so the user can switch it back.",
                },
              },
              required: [
                "datasetId",
                "columnId",
                "name",
                "isIncluded",
                "valueShape",
                "valuePickerRuleType",
              ],
              additionalProperties: false,
            },
          },
          manualEntryAttributes: {
            type: "array",
            description:
              "Fields users fill in by hand that no dataset column supplies, such as review notes. Never a field for where a case stands: every case type already has statuses.",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                isIncluded: {
                  type: "boolean",
                  description: "Whether the card preselects this attribute.",
                },
              },
              required: ["name", "isIncluded"],
              additionalProperties: false,
            },
          },
          statuses: {
            type: "array",
            minItems: 1,
            maxItems: MAX_PROPOSED_STATUSES,
            description:
              "The stages one case moves through, in workflow order, when the case type implies a workflow (an investigation, an application, an enrollment). Leave it out when cases have no workflow; the case type then starts with Active and Inactive.",
            items: {
              type: "object",
              properties: {
                name: {
                  type: "string",
                  description:
                    "Short status name the people working the cases already use, unique within the case type. For example Suspected.",
                },
                description: {
                  type: "string",
                  description:
                    "One sentence, written for the people working the cases, saying when a case belongs in this status. For example: A lab test came back positive.",
                },
                color: {
                  type: "string",
                  enum: ConceptStatus.PALETTE.map(prop("hex")),
                  description:
                    "Optional badge color. Leave it out to have a free color assigned.",
                },
              },
              required: ["name", "description"],
              additionalProperties: false,
            },
          },
          defaultStatusName: {
            type: "string",
            description:
              "The status a new case starts in. Must be one of `statuses`. Defaults to the first.",
          },
        },
        required: [
          "name",
          "description",
          "allowManualCreation",
          "sourceDatasets",
          "labelColumnId",
          "attributes",
          "manualEntryAttributes",
        ],
        additionalProperties: false,
      },
    },
  },
] as const;

/** OpenRouter tool definition for creating confirmed case types. */
export const CREATE_CASE_TYPES_TOOL_DEFINITIONS = [
  {
    type: "function",
    function: {
      name: "createCaseTypes",
      description:
        "Create one or more case types (concepts) in the workspace after the user has chosen them. Copy dataset and column ids verbatim from the schema. Each case needs a join key for every dataset it draws from, and at least one mapped attribute.",
      parameters: {
        type: "object",
        properties: {
          cases: {
            type: "array",
            items: {
              type: "object",
              properties: {
                name: { type: "string" },
                description: { type: "string" },
                allowManualCreation: { type: "boolean" },
                identities: {
                  type: "array",
                  minItems: 1,
                  description:
                    "One entry per contributing dataset, each naming the column that holds the shared entity key.",
                  items: {
                    type: "object",
                    properties: {
                      datasetId: { type: "string" },
                      primaryKeyColumnId: { type: "string" },
                    },
                    required: ["datasetId", "primaryKeyColumnId"],
                    additionalProperties: false,
                  },
                },
                attributes: {
                  type: "array",
                  items: {
                    type: "object",
                    properties: {
                      name: { type: "string" },
                      description: { type: "string" },
                      kind: {
                        type: "string",
                        enum: ["dataset_column", "manual_entry"],
                      },
                      datasetId: { type: "string" },
                      columnId: { type: "string" },
                      isLabel: { type: "boolean" },
                      valueShape: {
                        type: "string",
                        enum: ["single", "list"],
                        description:
                          "single keeps one value per case. list keeps every value the case has. Never list a join key or the label.",
                      },
                    },
                    required: ["name", "kind"],
                  },
                },
              },
              required: ["name", "identities", "attributes"],
            },
          },
        },
        required: ["cases"],
        additionalProperties: false,
      },
    },
  },
] as const;
