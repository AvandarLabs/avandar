import { prop } from "@avandar/utils";
import { CONTINUITY_STAGE } from "../../continuityStage";
import { getHeadingBottom } from "./getHeadingBottom";
import { getStageCopyFromText } from "./getStageCopyFromText";
import type {
  ResolvedVideoComponents,
  ResolvedVideoSemantic,
} from "../../../videoTheme/videoTheme.types";
import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";
import type { HeadingPlace } from "./getHeadingBottom";
import type { StageCopy, StageRow } from "./getStageCopyFromText";

type LayoutOptions = {
  content: Extract<ContinuityBeat["content"], { kind: "thesis" }>;
  thesis: ResolvedVideoComponents["Thesis"];
  stage: ResolvedVideoSemantic["text"]["stage"];
  /** Where the title above the statement stands. */
  heading: HeadingPlace;
  /** Roughness of the line under the takeaway. */
  roughness: number;
};
/** A statement at a share of its size. */
type ScaledOptions = LayoutOptions & { scale: number };
/** A row of words at its place on the stage. */
type PlacedRow = StageRow & Readonly<{ top: number }>;
/** A paragraph whose rows have their place on the stage. */
export type PlacedCopy = Omit<StageCopy, "rows"> &
  Readonly<{ rows: readonly PlacedRow[] }>;
/** The line under the takeaway, the same for each of its rows. */
export type ThesisMark = Readonly<{
  strokeWidth: number;
  /** From the baseline to the middle of the line. */
  drop: number;
  /** The most a rough line may be moved at its ends, before its roughness. */
  randomness: number;
}>;
/** Where a statement and its line stand on the stage. */
export type ThesisLayout = Readonly<{
  left: number;
  lines: readonly PlacedCopy[];
  emphasis: PlacedCopy;
  mark: ThesisMark;
}>;

/** How far the hand-drawn library moves the ends of a line on its own. */
const LIBRARY_RANDOMNESS = 5;
/** Each step a statement gets smaller by until it fits, and its last one. */
const SHRINK_STEP = 0.02;
const NUM_SHRINK_STEPS = 45;
/** The most of the stage's height a title may claim from a statement. */
const MAX_TITLE_SHARE = 0.25;

/**
 * A line as thick as the letters' strokes, clear of the letters that hang the
 * lowest. It may sway by its own thickness, so its room is known beforehand.
 */
function _getMark({
  emphasis: { rows, descent, upright },
  roughness,
}: Readonly<{ emphasis: StageCopy; roughness: number }>): ThesisMark {
  const longest = Math.max(...rows.map(prop("width")));
  const lowest = Math.max(descent, ...rows.map(prop("below")));
  // The library bows a line by a 200th of its length on top of moving it.
  const swayPerUnit = roughness * (1 + longest / 200);
  return {
    strokeWidth: upright,
    // The sway, half the line, and as much again between it and the letters.
    drop: lowest + 2 * upright,
    randomness: Math.min(LIBRARY_RANDOMNESS, upright / (swayPerUnit || 1)),
  };
}

type Block = { copy: StageCopy; gap: number; below: number };
type Placed = { copies: PlacedCopy[]; bottom: number };

/**
 * Stacks paragraphs from zero down. Rows keep their line height, or stand
 * farther apart where the ink of one would reach into the next.
 */
function _stackBlocks(blocks: readonly Block[]): Placed {
  type State = Placed & { inkBottom: number };
  return blocks.reduce<State>(
    (state, { copy, gap, below }) => {
      const start = { ...state, bottom: state.bottom + gap, rows: [] };
      const placed = copy.rows.reduce<State & { rows: PlacedRow[] }>(
        (before, row) => {
          const top = Math.max(
            before.bottom,
            before.inkBottom + copy.upright + row.above - copy.baseline,
          );
          return {
            ...before,
            rows: [...before.rows, { ...row, top }],
            bottom: top + copy.lineHeight,
            inkBottom: top + copy.baseline + Math.max(row.below, below),
          };
        },
        start,
      );
      const { rows, bottom, inkBottom } = placed;
      return {
        copies: [...state.copies, { ...copy, rows }],
        bottom,
        inkBottom,
      };
    },
    { copies: [], bottom: 0, inkBottom: -Infinity },
  );
}

/** The paragraphs of a statement at a share of their size, and its line. */
function _makeBlocks({
  content,
  thesis: {
    inset: { x: side = 0 },
    gap,
    emphasisGap,
  },
  stage,
  roughness,
  scale,
}: Readonly<ScaledOptions>): {
  blocks: Block[];
  emphasis: StageCopy;
  mark: ThesisMark;
  /** How far the line reaches below the baseline of its row. */
  markDepth: number;
} {
  const isLed = content.leads === "emphasis";
  const measure = ({ text, isLarge }: { text: string; isLarge: boolean }) => {
    const role = isLarge ? stage.thesis : stage.thesisEmphasis;
    return getStageCopyFromText({
      text,
      role,
      fontSize: role.fontSize * scale,
      width: CONTINUITY_STAGE.width - 2 * side,
    });
  };
  const emphasis = measure({ text: content.emphasis, isLarge: isLed });
  const mark = _getMark({ emphasis, roughness });
  const markDepth = mark.drop + 1.5 * mark.strokeWidth;
  const lines = content.lines.map((text, index) => {
    const copy = measure({ text, isLarge: !isLed });
    return { copy, gap: index === 0 ? 0 : gap * scale, below: 0 };
  });
  const last = {
    copy: emphasis,
    gap: (gap + emphasisGap) * scale,
    below: markDepth,
  };
  return { blocks: [...lines, last], emphasis, mark, markDepth };
}

/**
 * How far down a settled statement leaves the stage to its title: one row of
 * each at the theme's size and a row to spare. A longer title gets smaller to
 * stay in it, and so does very large type, which would leave the statement
 * too little.
 */
function _getTitleRoom({
  stage,
  heading,
}: Readonly<Pick<LayoutOptions, "stage" | "heading">>): number {
  const [title, subtitle] = [stage.heading, stage.subtitle].map((role) => {
    return getStageCopyFromText({
      text: "g",
      role,
      fontSize: role.fontSize,
      width: CONTINUITY_STAGE.width,
    });
  });
  const bottom = getHeadingBottom({ place: heading, title, subtitle });
  return Math.min(
    bottom + subtitle.lineHeight,
    (heading.inset.top ?? 0) + MAX_TITLE_SHARE * CONTINUITY_STAGE.height,
  );
}

/**
 * Where a stack of rows starts when it is centered in the theme's area. One
 * that would reach the title is centered in what is left below the title.
 */
function _getStackPlace({
  thesis: {
    inset: { top: above = 0, bottom: under = 0 },
  },
  titleRoom,
  bottom,
}: Readonly<
  Pick<LayoutOptions, "thesis"> & { titleRoom: number; bottom: number }
>): { top: number; area: number } {
  const [place, lowerPlace] = [above, Math.max(above, titleRoom)].map(
    (start) => {
      const area = CONTINUITY_STAGE.height - under - start;
      return { top: start + (area - bottom) / 2, area };
    },
  );
  return place.top < titleRoom ? lowerPlace : place;
}

/** The statement at a share of its size, and whether its area holds it. */
function _placeAtScale({
  titleRoom,
  ...options
}: Readonly<ScaledOptions & { titleRoom: number }>): {
  layout: ThesisLayout;
  fits: boolean;
} {
  const { blocks, emphasis, mark, markDepth } = _makeBlocks(options);
  const { copies, bottom } = _stackBlocks(blocks);
  const { top, area } = _getStackPlace({
    thesis: options.thesis,
    titleRoom,
    bottom,
  });
  // The last line hangs out of its row, which alone is centered.
  const overhang = Math.max(
    0,
    markDepth - (emphasis.lineHeight - emphasis.baseline),
  );
  const placed = copies.map((copy) => {
    return {
      ...copy,
      rows: copy.rows.map((row) => {
        return { ...row, top: row.top + top };
      }),
    };
  });
  return {
    layout: {
      left: options.thesis.inset.x ?? 0,
      lines: placed.slice(0, -1),
      emphasis: placed[placed.length - 1],
      mark,
    },
    fits: bottom + 2 * overhang <= area,
  };
}

/**
 * Where the stage draws a statement: centered in the theme's area for it, with
 * room for a line under every row of the takeaway. A settled statement, or one
 * that sets its line, gets smaller until its area holds it. A settled one also
 * leaves the title its room.
 */
export function getThesisLayoutFromContent(
  options: Readonly<LayoutOptions>,
): ThesisLayout {
  const { settled, underline } = options.content;
  const titleRoom = settled ? _getTitleRoom(options) : 0;
  const place = (step: number): ThesisLayout => {
    const { layout, fits } = _placeAtScale({
      ...options,
      titleRoom,
      scale: 1 - step * SHRINK_STEP,
    });
    const isLast = step === NUM_SHRINK_STEPS || !(settled || underline);
    return fits || isLast ? layout : place(step + 1);
  };
  return place(0);
}
