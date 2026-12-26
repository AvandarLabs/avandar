import { parseProposeCaseType } from "@sbfn/chat/PostChatMessages/parsing/parseProposeCaseType.ts";

/** Sample deaths dataset ID shared across proposeCaseType parser tests. */
export const DEATHS_DATASET_ID = "0f2c9f3e-aaaa-4bbb-8ccc-ddddeeeeffff";

/** Sample census dataset ID shared across proposeCaseType parser tests. */
export const CENSUS_DATASET_ID = "0f2c9f3e-bbbb-4bbb-8ccc-ddddeeeeffff";

/** Primary key column ID on the deaths dataset fixture. */
export const DEATHS_KEY_COLUMN_ID = "1a2b3c4d-aaaa-4bbb-8ccc-ddddeeeeffff";

/** Primary key column ID on the census dataset fixture. */
export const CENSUS_KEY_COLUMN_ID = "1a2b3c4d-bbbb-4bbb-8ccc-ddddeeeeffff";

/** State column ID on the deaths dataset fixture. */
export const STATE_COLUMN_ID = "2b3c4d5e-aaaa-4bbb-8ccc-ddddeeeeffff";

/** Population column ID on the census dataset fixture. */
export const POPULATION_COLUMN_ID = "2b3c4d5e-bbbb-4bbb-8ccc-ddddeeeeffff";

/** Symptoms column ID on the deaths dataset fixture. */
export const SYMPTOMS_COLUMN_ID = "3c4d5e6f-aaaa-4bbb-8ccc-ddddeeeeffff";

/** Parses a draft against a catalog that lists no columns. */
export function parseWithEmptyCatalog(
  argsJson: string | undefined,
): ReturnType<typeof parseProposeCaseType> {
  return parseProposeCaseType(argsJson, { columns: [] });
}

/** A one-dataset proposal: the join key is the deaths key, the label State. */
export function buildProposalJson(attributes: readonly unknown[]): string {
  return JSON.stringify({
    name: "Measles case",
    sourceDatasets: [
      {
        datasetId: DEATHS_DATASET_ID,
        primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
      },
    ],
    labelColumnId: STATE_COLUMN_ID,
    attributes,
    manualEntryAttributes: [],
  });
}

/** Builds a raw attribute payload for the deaths dataset fixture. */
export function createAttributeRecord(
  options: Readonly<{ columnId: string; name: string; valueShape?: unknown }>,
): Record<string, unknown> {
  const { columnId, name, valueShape } = options;
  return {
    datasetId: DEATHS_DATASET_ID,
    columnId,
    name,
    isIncluded: true,
    valuePickerRuleType: "first",
    ...(valueShape === undefined ? {} : { valueShape }),
  };
}

/** A minimal valid proposal, plus whatever fields a case adds. */
export function parseWithFields(
  fields: Record<string, unknown>,
): ReturnType<typeof parseProposeCaseType> {
  return parseWithEmptyCatalog(
    JSON.stringify({
      name: "Cholera case",
      sourceDatasets: [
        {
          datasetId: DEATHS_DATASET_ID,
          primaryKeyColumnId: DEATHS_KEY_COLUMN_ID,
        },
      ],
      attributes: [],
      manualEntryAttributes: [],
      ...fields,
    }),
  );
}
