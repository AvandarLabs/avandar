import { prop } from "@avandar/utils";
import { useThemedType } from "./useThemedType";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "./SpecimenAliquotBalance.schema";

/** The type column of a label, without its words, size and place. */
export type AliquotColumn = Pick<LabelRoom, "width" | "maxLines">;

/** Columns shared by the painters of the labels and by the row heights. */
export const ALIQUOT_COLUMNS = {
  /** The figure under a tube. */
  volume: { width: 110, maxLines: 1 },
  /** The name of a tube. */
  label: { width: 110, maxLines: 5 },
  /** The identifier of a tube. */
  id: { width: 110, maxLines: 3 },
  /** The name of a quantity in the ledger. */
  ledger: { width: 175, maxLines: 5 },
  /** A quantity in the ledger. */
  ledgerValue: { width: 65, maxLines: 1 },
  /** One term of the equation. */
  equation: { width: 60, maxLines: 1 },
} as const satisfies Record<string, AliquotColumn>;

type Kind = keyof typeof ALIQUOT_COLUMNS;

/** Room for the largest letters below their usual first baseline. */
const DEPTHS: Record<Kind, number> = {
  volume: 20,
  label: 95,
  id: 60,
  ledger: 58,
  ledgerValue: 24,
  equation: 24,
};
/** The widest figure a volume is ever painted with. */
const WIDEST_FIGURE = "12.0";
/** The widest part of an equation. */
const WIDEST_TOTAL = "12 =";

function _getRooms({
  kind,
  texts,
}: Readonly<{ kind: Kind; texts: readonly string[] }>) {
  return texts.map((text) => {
    return { ...ALIQUOT_COLUMNS[kind], text, y: 0, bottom: DEPTHS[kind] };
  });
}

/**
 * The sizes the theme gives every kind of label, as far as all labels of a
 * kind have room. Read by `useAliquotLayout`.
 */
export function useAliquotTypes(input: Input): Record<Kind, RoomyType> {
  const tubes = [input.parent, ...input.aliquots];
  const figures = [WIDEST_FIGURE];
  return {
    volume: useThemedType({
      step: "2xl",
      rooms: _getRooms({ kind: "volume", texts: figures }),
    }),
    label: useThemedType({
      step: "xs",
      rooms: _getRooms({ kind: "label", texts: tubes.map(prop("label")) }),
    }),
    id: useThemedType({
      step: "3xs",
      rooms: _getRooms({ kind: "id", texts: tubes.map(prop("id")) }),
    }),
    ledger: useThemedType({
      step: "3xs",
      rooms: _getRooms({ kind: "ledger", texts: Object.values(input.copy) }),
    }),
    ledgerValue: useThemedType({
      step: "xl",
      rooms: _getRooms({ kind: "ledgerValue", texts: figures }),
    }),
    equation: useThemedType({
      step: "2xl",
      rooms: _getRooms({ kind: "equation", texts: [WIDEST_TOTAL] }),
    }),
  };
}
