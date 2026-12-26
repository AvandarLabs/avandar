import { prop } from "@avandar/utils";
import { getTextLinesFromLayout } from "../../primitives/FitText/wrapTextToLines";
import {
  getRoomyLabelLayout,
  getRoomySizes,
} from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";

/** The place of one label of a stack. */
export type StackedLabel = { y: number; bottom: number; fontSize: FitTextSize };

/** The size the stacks are laid out for. */
const USUAL_SIZE = 12;
/**
 * The least distance of two lines, how far one reaches up, and how far over
 * the next label's baseline a label ends. All in type sizes.
 */
const LINE = { pitch: 1.3, ascent: 0.95, clearance: 1.3 };
/** The most a label stands apart from the one over it, in type sizes. */
const MOST_GAP = 2;

type Stack = {
  fontSize: FitTextSize;
  /** The lines kept for each label. */
  numLines: number[];
  /** The height the labels leave over, or less than zero. */
  free: number;
  /** Whether no word is broken. */
  isWhole: boolean;
};

type StackRoom = {
  /** The wordings each label can have, from the top down. */
  labels: ReadonlyArray<readonly string[]>;
  width: number;
  top: number;
  bottom: number;
};

/** The lines one wording takes at a size, and whether its words stay whole. */
function _measureWording({
  text,
  ...type
}: Readonly<{
  text: string;
  width: number;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>) {
  const layout = getRoomyLabelLayout({ ...type, text });
  const lines = layout ? getTextLinesFromLayout(layout) : [text];
  return {
    numLines: Math.max(1, lines.length),
    isWhole: lines.join(" ") === text.trim().split(/\s+/u).join(" "),
  };
}

function _getStack({
  labels,
  width,
  top,
  bottom,
  role,
  fontSize,
}: Readonly<
  StackRoom & Readonly<{ role: ResolvedTypeStyle; fontSize: FitTextSize }>
>): Stack {
  const measured = labels.map((texts) => {
    return texts.map((text) => {
      return _measureWording({ text, width, role, fontSize });
    });
  });
  const numLines = measured.map((texts) => {
    return Math.max(...texts.map(prop("numLines")));
  });
  const height = numLines.reduce((sum, lines) => {
    return sum + lines * fontSize * LINE.pitch;
  }, 0);
  return {
    fontSize,
    numLines,
    free: bottom - top - height,
    isWhole: measured.flat().every(({ isWhole }) => {
      return isWhole;
    }),
  };
}

/** Shares the free height of a stack between its labels. */
function _getPlacesFromStack({
  stack: { fontSize, numLines, free },
  top,
  bottom,
}: Readonly<{ stack: Stack; top: number; bottom: number }>): StackedLabel[] {
  const gap = Math.min(
    MOST_GAP * fontSize,
    Math.max(0, free) / Math.max(1, numLines.length - 1),
  );
  const baselines = numLines.reduce<number[]>(
    (places, lines, index) => {
      return [...places, places[index] + lines * fontSize * LINE.pitch + gap];
    },
    [top + LINE.ascent * fontSize],
  );
  return numLines.map((_lines, index) => {
    const isLast = index === numLines.length - 1;
    return {
      fontSize,
      y: baselines[index],
      bottom: isLast
        ? bottom
        : baselines[index + 1] - LINE.clearance * fontSize,
    };
  });
}

/**
 * Places labels under each other on a card. Every label gets the lines that
 * the longest of its wordings takes, so nothing shifts when a status changes,
 * and the free height is shared between them. A theme's larger type is
 * followed as far as whole words fit.
 */
export function useStackedLabels(room: Readonly<StackRoom>): StackedLabel[] {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const themeSize = GraphicThemeHooks.useGraphicFontSize("3xs");
  const stacks = getRoomySizes(themeSize).map((fontSize) => {
    return _getStack({ ...room, role, fontSize });
  });
  const stack =
    stacks.find(({ fontSize, free, isWhole }) => {
      return fontSize <= USUAL_SIZE || (free >= 0 && isWhole);
    }) ?? stacks[stacks.length - 1];
  return _getPlacesFromStack({ stack, top: room.top, bottom: room.bottom });
}
