import { getSegmentsFromText } from "../../../../textMetrics/getSegmentsFromText";
import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import {
  GRAPHIC_HEIGHT,
  GRAPHIC_WIDTH,
} from "../../../graphics-common/graphicCanvas.constants";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getConservativeWidthFromText } from "../../../text/getConservativeWidthFromText";
import { getTextFitInsideOwnBounds } from "../../../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  ICON_Y,
  LABEL_Y,
  LABEL_WIDTH,
  NOTE_Y,
  ORDINAL_INSET,
  ORDINAL_Y,
  STAGE_TOP,
  STAGE_WIDTH,
  WIDEST_RING,
} from "./PipelineStage.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { DataPipelineInput } from "../../../presets/DataPipeline/DataPipeline.schema";

/** Type sizes of a card's title, note and number. */
export type StageTextSizes = Readonly<
  Record<"cardTitle" | "note" | "pill", number>
>;

/** Bare card between a word and what stands next to it. */
const WORD_GAP = 2;
/** Width of the units a face states its advances in. */
const UNITS_PER_EM = 1000;
/** Smaller type cannot be read, so an icon this large may cross its title. */
const SMALLEST_TYPE = 10;

type Words = Readonly<{ role: ResolvedTypeStyle; texts: readonly string[] }>;
/** The most room a set of words takes, as shares of its type size. */
type Extent = Readonly<{ above: number; below: number; width: number }>;

/** The advance of one line, letter spacing included, per unit of type size. */
function _getWidthPerEm({
  role,
  text,
}: Readonly<{ role: ResolvedTypeStyle; text: string }>): number {
  const drawn = getSegmentsFromText(text, role.textTransform)
    .map((segment) => {
      return segment.text;
    })
    .join("");
  const spacing = Math.max(0, role.letterSpacing ?? 0);
  const advances = getConservativeWidthFromText({
    text: drawn,
    fontSize: UNITS_PER_EM,
    mono: VIDEO_FONT_REGISTRY[role.fontId].spacing === "monospace",
  });
  return advances / UNITS_PER_EM + spacing * Array.from(drawn).length;
}

function _getExtent({ role, texts }: Words): Extent {
  return texts.reduce<Extent>(
    (extent, text) => {
      const measured = getTextFitInsideOwnBounds(
        getSingleLineSlotFromHint({
          item: "data-pipeline",
          tokenPath: "text.graphic",
          ...{ role, text, fontSize: role.fontSize, anchor: "middle" },
          x: GRAPHIC_WIDTH / 2,
          y: GRAPHIC_HEIGHT / 2,
        }),
      );
      // `Text` reports words that cannot be measured where it paints them.
      if (!measured.ok) {
        return extent;
      }
      const { above, below } = getLetterReachFromLayout(measured.value);
      return {
        above: Math.max(extent.above, above / role.fontSize),
        below: Math.max(extent.below, below / role.fontSize),
        // `Text` checks the width of a face with bundled glyphs by itself.
        width:
          measured.value.profile === "classic"
            ? Math.max(extent.width, _getWidthPerEm({ role, text }))
            : extent.width,
      };
    },
    { above: 0, below: 0, width: 0 },
  );
}

/** The theme's size, or the largest one that fits the room if that is less. */
function _getSizeInRoom({
  role,
  extent,
  room,
}: Readonly<{
  role: ResolvedTypeStyle;
  extent: Extent;
  room: Readonly<{ above: number; width: number }>;
}>): number {
  const largest = Math.min(
    room.above / extent.above,
    room.width / extent.width,
  );
  return Math.min(role.fontSize, Math.max(SMALLEST_TYPE, largest));
}

/** How far the painted parts around a card's words reach toward them. */
function useSurroundings(): { cardEdge: number; iconBottom: number } {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const style = GraphicThemeHooks.useGraphicProps({
    name: "DataPipeline",
    props: {},
  });
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const outline = Math.max(panel.strokeWidth, style.activeStrokeWidth);
  const rim = Math.max(WIDEST_RING, shapes.stroke(style.iconStrokeWidth));
  return {
    cardEdge: STAGE_TOP + shapes.stroke(outline) / 2,
    iconBottom: ICON_Y + style.iconRadius + rim / 2,
  };
}

/**
 * The type sizes the words of all cards share. They are the theme's own, and
 * only smaller where the words would otherwise leave their card or run into
 * its icon or each other. The note gives way to the title over it.
 */
export function useStageTextSizes(
  stages: DataPipelineInput["stages"],
): StageTextSizes {
  const { cardTitle, note, pill } =
    GraphicThemeHooks.useGraphicTokens().text.graphic;
  const { cardEdge, iconBottom } = useSurroundings();
  const getWords = (key: "label" | "detail") => {
    return stages.map((stage) => {
      return stage[key];
    });
  };
  const title = _getExtent({ role: cardTitle, texts: getWords("label") });
  const titleSize = _getSizeInRoom({
    role: cardTitle,
    extent: title,
    room: { above: LABEL_Y - iconBottom - WORD_GAP, width: LABEL_WIDTH },
  });
  const titleBottom = LABEL_Y + title.below * titleSize;
  return {
    cardTitle: titleSize,
    note: _getSizeInRoom({
      role: note,
      extent: _getExtent({ role: note, texts: getWords("detail") }),
      room: { above: NOTE_Y - titleBottom - WORD_GAP, width: LABEL_WIDTH },
    }),
    pill: _getSizeInRoom({
      role: pill,
      extent: _getExtent({ role: pill, texts: ["01", "02", "03", "04"] }),
      room: {
        above: ORDINAL_Y - cardEdge - WORD_GAP,
        width: STAGE_WIDTH - 2 * ORDINAL_INSET,
      },
    }),
  };
}
