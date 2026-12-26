import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import { getLetterReachFromLayout } from "../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedWidthFromLayout } from "../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import {
  getRoomyLabelSlot,
  type LabelRoom,
} from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { getWorkPartitionFromInput } from "./getWorkPartitionFromInput";

type Piece = ReturnType<typeof getWorkPartitionFromInput>[number];

/** Where an item's name and value go. */
export type WorkName = {
  room: Pick<
    LabelRoom,
    "x" | "y" | "bottom" | "width" | "fontSize" | "maxLines" | "anchor" | "fit"
  >;
  value: { x: number; y: number; anchor: "middle" | "end" };
  /** The letter in the piece and in its row, or undefined for a name inside. */
  letter: string | undefined;
  /** The first baseline of its row in the list, or undefined inside. */
  rowY: number | undefined;
};

/** Space kept beside a name inside its piece. */
const INSET = 10;
/** Space kept over a name and under its value. */
const LOW_INSET = 3;
const NAME_SIZE = 14;
/** The tallest a name inside a piece may be. */
const MAX_LINES = 3;
/** Lines inside a piece stand no further apart than this. */
const LOOSEST_LINES = 1.6;
const DEFAULT_LINE_HEIGHT = 1.3;
/** The name's end and the value's baseline, from the middle of the piece. */
const NAME_BOTTOM = 0;
const LAST_BASELINE = -4;
const VALUE = { dy: 18, depth: 5 };
/** The list of names beside the slab. */
const LIST = { x: 660, y: 222, step: 56, width: 226, valueX: 924 };

type PieceName = {
  piece: Piece;
  index: number;
  role: ResolvedTypeStyle;
};

/** The middle of a piece once the gutters are open. */
function _getMiddleFromPiece(piece: Piece) {
  return {
    x: piece.x + piece.shiftX + piece.width / 2,
    y: piece.y + piece.shiftY + piece.height / 2,
  };
}

/** The room for a name with its first baseline at `y` in its piece. */
function _getRoomInside({
  piece,
  index,
  y,
}: Readonly<{ piece: Piece; index: number; y: number }>): WorkName["room"] {
  const middle = _getMiddleFromPiece(piece);
  return {
    x: middle.x,
    y,
    bottom: middle.y + NAME_BOTTOM,
    width: piece.width - 2 * INSET,
    fontSize: NAME_SIZE,
    maxLines: MAX_LINES,
    anchor: "middle",
    fit: {
      slotId: `workItems.${index}.label`,
      fieldPath: ["workItems", index, "label"],
    },
  };
}

/** The name as it breaks inside its piece, or undefined if it cannot fit. */
function _getLayoutInside({ piece, index, role }: Readonly<PieceName>) {
  const room = _getRoomInside({
    piece,
    index,
    y: _getMiddleFromPiece(piece).y + LAST_BASELINE,
  });
  if (room.width <= NAME_SIZE) {
    return undefined;
  }
  const measured = getTextFitInsideOwnBounds(
    getSlotWithRoomForSpacing({
      bottom: room.bottom,
      slot: getRoomyLabelSlot({
        ...room,
        text: piece.label,
        role,
        item: "work-decomposition",
      }),
    }),
  );
  return measured.ok ? measured.value : undefined;
}

/** A name in the middle of its settled piece, if whole words fit there. */
function _getNameInside({
  piece,
  index,
  role,
}: Readonly<PieceName>): WorkName | undefined {
  const layout = _getLayoutInside({ piece, index, role });
  if (!layout) {
    return undefined;
  }
  const middle = _getMiddleFromPiece(piece);
  const { above, numLines } = getLetterReachFromLayout(layout);
  const lineHeight = Math.min(
    role.lineHeight ?? DEFAULT_LINE_HEIGHT,
    LOOSEST_LINES,
  );
  const y = middle.y + LAST_BASELINE - (numLines - 1) * NAME_SIZE * lineHeight;
  const valueY = middle.y + VALUE.dy;
  const words = piece.label.trim().split(/\s+/u).join(" ");
  const isWhole = getTextLinesFromLayout(layout).join(" ") === words;
  const reach = piece.height / 2 - LOW_INSET;
  const hasRoom =
    y - above >= middle.y - reach &&
    valueY + VALUE.depth <= middle.y + reach &&
    getPaintedWidthFromLayout(layout) <= piece.width - 2 * INSET;
  return isWhole && hasRoom
    ? {
        room: _getRoomInside({ piece, index, y }),
        value: { x: middle.x, y: valueY, anchor: "middle" },
        letter: undefined,
        rowY: undefined,
      }
    : undefined;
}

/**
 * Decides once, from the settled pieces, where every name goes: inside its
 * piece, or in a list beside the slab with the same letter in both places.
 * Values keep their room when they are hidden, so no name moves with them.
 */
export function getWorkNames({
  pieces,
  role,
}: Readonly<{
  pieces: readonly Piece[];
  role: ResolvedTypeStyle;
}>): WorkName[] {
  const inside = pieces.map((piece, index) => {
    return _getNameInside({ piece, index, role });
  });
  return inside.map((name, index) => {
    if (name) {
      return name;
    }
    const row = inside.slice(0, index).filter((other) => {
      return other === undefined;
    }).length;
    const y = LIST.y + row * LIST.step;
    return {
      room: {
        x: LIST.x,
        y,
        bottom: y + LIST.step - NAME_SIZE - 6,
        width: LIST.width,
        fontSize: NAME_SIZE,
        maxLines: 2,
        anchor: "start",
        fit: {
          slotId: `workItems.${index}.label`,
          fieldPath: ["workItems", index, "label"],
        },
      },
      value: { x: LIST.valueX, y, anchor: "end" },
      letter: String.fromCharCode("A".charCodeAt(0) + row),
      rowY: y,
    };
  });
}
