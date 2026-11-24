import {
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import { getSchemaEvolutionCaptionSlots } from "./getSchemaEvolutionCaptionSlots";
import { getSchemaEvolutionHeaderSlots } from "./getSchemaEvolutionHeaderSlots";
import { getSchemaEvolutionRowSlots } from "./getSchemaEvolutionRowSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type { TextSlot } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../SchemaColumnEvolution.schema";

type SchemaEvolutionSlotContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  canvas: Readonly<{ width: number; height: number }>;
};

function _buildRowRelations(prefix: string): StockTextNeighbors[] {
  const labelId = `${prefix}.label`;
  const idSlotId = `${prefix}.id`;
  const recordedId = `${prefix}.recordedValue`;
  const addedId = `${prefix}.addedValue`;
  return [
    {
      slotId: labelId,
      below: [idSlotId],
      right: [recordedId, addedId],
    },
    {
      slotId: idSlotId,
      above: [labelId],
      right: [recordedId, addedId],
    },
    {
      slotId: recordedId,
      left: [labelId, idSlotId],
      right: [addedId],
    },
    {
      slotId: addedId,
      left: [recordedId, labelId, idSlotId],
    },
  ];
}

function _buildRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const rowPrefixes = [
    ...input.earlierRecords.map((_, index) => {
      return `earlierRecords.${index}`;
    }),
    "laterRecord",
  ];
  return [
    ...(input.showVersionLabels
      ? [
          { slotId: "phaseLabels.before", right: ["phaseLabels.expanded"] },
          { slotId: "phaseLabels.expanded", left: ["phaseLabels.before"] },
          { slotId: "phaseLabels.later", below: ["evidenceLabel"] },
          { slotId: "evidenceLabel", above: ["phaseLabels.later"] },
        ]
      : []),
    { slotId: "fields.existingLabel", right: ["fields.addedLabel"] },
    { slotId: "fields.addedLabel", left: ["fields.existingLabel"] },
    ...rowPrefixes.flatMap(_buildRowRelations),
  ];
}

/**
 * Declares every `SchemaColumnEvolution` caption, column header, and record
 * row text slot for `schemaColumnEvolutionContract` and
 * `SchemaColumnEvolution`.
 */
export function getSchemaEvolutionTextSlots({
  input,
  theme,
}: Readonly<SchemaEvolutionSlotContext>): readonly TextSlot[] {
  const slots = [
    ...getSchemaEvolutionCaptionSlots({ input, theme }),
    ...getSchemaEvolutionHeaderSlots({ input, theme }),
    ...getSchemaEvolutionRowSlots({ input, theme }),
  ];
  return withStockTextClearance(slots, _buildRelations(input));
}
