import { getRoomyLabelSlot } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import { getSlotWithRoomForSpacing } from "../../primitives/LabelInRoom/getSlotWithRoomForSpacing";
import { useLabelInRoom } from "../../primitives/LabelInRoom/useLabelInRoom";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CAPTION_BAND, type Edges } from "./draftLayoutHelpers";
import { getPaintedTextBox } from "./getPaintedTextBox";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { LabelRoom } from "../../primitives/LabelInRoom/getRoomyLabelSlot";
import type { RoomyType } from "../../primitives/RoomyLabel/roomyLabelHelpers";
import type { Input } from "./UtteranceToModelDraft.schema";

/** The room of the sentence's title. */
export const SOURCE_TITLE_ROOM = {
  ...{ x: 60, y: 45 },
  ...{ width: 840, bottom: 64, maxLines: 2 },
};
/** The room of the draft's own title, but for its width. */
const DRAFT_TITLE_ROOM = {
  ...{ x: 60, y: 230 },
  ...{ bottom: CAPTION_BAND.y + CAPTION_BAND.height - 1, maxLines: 2 },
};
/**
 * How wide the draft's title may be, the usual width first. A phrase passes on
 * the right of the title, so only letters that need more room get it.
 */
const DRAFT_TITLE_WIDTHS = [400, 480, 560];
/** The least that is kept free of what moves, around a single line. */
const LEAST_COVER = { top: 214, bottom: 255 };
/** How far the cover reaches to either side of the title and over it. */
const COVER_MARGIN = 4;

/** The draft's title as it is painted, and the size of both titles. */
export type DraftTitle = {
  type: RoomyType;
  /** Undefined when preflight has recorded that it does not fit. */
  fitted: StockTextLayout | undefined;
  /** The part of the stage around its words that nothing else is seen in. */
  cover: Edges;
};

/** The narrowest width of the title that its letters can be set in. */
function useTitleWidth(room: Readonly<Omit<LabelRoom, "width">>): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { bottom } = room;
  return (
    DRAFT_TITLE_WIDTHS.find((width) => {
      const item = "utterance-to-model-draft";
      const slot = getRoomyLabelSlot({ ...room, width, role, item });
      return getTextFitInsideOwnBounds(
        getSlotWithRoomForSpacing({ slot, bottom }),
      ).ok;
    }) ?? DRAFT_TITLE_WIDTHS[DRAFT_TITLE_WIDTHS.length - 1]
  );
}

/** Measures the draft's title, so that what moves can go around its words. */
export function useDraftTitle(copy: Readonly<Input["copy"]>): DraftTitle {
  const [width] = DRAFT_TITLE_WIDTHS;
  const type = useRoomyType({
    step: "md",
    rooms: [
      { ...SOURCE_TITLE_ROOM, text: copy.source },
      { ...DRAFT_TITLE_ROOM, text: copy.draft, width },
    ],
  });
  const room = {
    ...DRAFT_TITLE_ROOM,
    y: DRAFT_TITLE_ROOM.y + type.drop,
    text: copy.draft,
    fontSize: type.fontSize,
    fit: {
      slotId: "copy.draft",
      fieldPath: ["copy", "draft"],
      bounds: CAPTION_BAND,
    },
  };
  const { x, y } = room;
  const fitted = useLabelInRoom({ ...room, width: useTitleWidth(room) });
  const letters = fitted
    ? getPaintedTextBox(fitted)
    : { left: 0, top: 0, right: width, bottom: 0 };
  return {
    ...{ type, fitted },
    cover: {
      left: x + letters.left - COVER_MARGIN,
      top: Math.min(LEAST_COVER.top, y + letters.top - COVER_MARGIN),
      right: x + letters.right + COVER_MARGIN,
      bottom: Math.max(LEAST_COVER.bottom, y + letters.bottom),
    },
  };
}
