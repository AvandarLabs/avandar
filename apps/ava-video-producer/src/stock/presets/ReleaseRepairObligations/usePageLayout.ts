import { getLastBaselineRise } from "../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getRoomyLabelLayout } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  getVisibleReleaseIssueRowsFromInput,
  type NumberedIssue,
} from "./getVisibleReleaseIssueRowsFromInput";
import { PAGE, PAGE_PADDING } from "./releaseLayout.constants";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Input } from "./ReleaseRepairObligations.schema";

/** Words on the page before they have a place. */
type Words = {
  text: string;
  fit: TextFitHint;
  fontSize: FitTextSize;
  /** The point these words name, if they are not a heading. */
  row?: NumberedIssue;
  /** The space above them, as a share of the usual space. */
  gap: number;
};

/** Words with their place on the page. */
export type PageWords = Words & {
  /** From the left side of the page. */
  x: number;
  width: number;
  baseline: number;
  /** Where the room for the last line ends. */
  bottom: number;
};

/** Words with the room they ask for. */
type Measured = Words & {
  /** From the top of their room to the first baseline. */
  ascent: number;
  /** From the first baseline to the last one. */
  rise: number;
  /** The same with lines as close as they can be read. */
  leastRise: number;
  /** Under the last baseline. */
  depth: number;
};

/** The columns of headings and of the names of points. */
const COLUMNS = {
  heading: { x: 20, width: 260 },
  point: { x: 32, width: 232 },
};
/** The most lines any words on the page are set on. */
export const MOST_PAGE_LINES = 3;
/** Half of the room of a mark, with its line. */
const MARK_REACH = 15;
/** From the middle of a mark to the baseline of the words beside it. */
export const MARK_TO_BASELINE = 4;
/** The space above a heading, in a full page and in one with room to spare. */
const GAP = { least: 5, most: 26 };
/** The most points that are named in larger letters. */
const FEW_POINTS = 2;
/** The closest lines, in shares of the font size. */
const CLOSEST_LINES = 1.05;

/** The name of a point, with the point it belongs to. */
function _getPointWords({
  row,
  fontSize,
}: Readonly<{ row: NumberedIssue; fontSize: FitTextSize }>): Words {
  const index = row.ordinal - 1;
  return {
    text: row.issue.label,
    fit: {
      slotId: `issues.${index}.artifact.label`,
      fieldPath: ["issues", index, "label"],
    },
    fontSize,
    row,
    gap: 0.4,
  };
}

/** The headings and points of the page from the top down. */
function _getWords({
  input,
  sizes: { title, small: fontSize },
}: Readonly<{
  input: Input;
  sizes: { title: FitTextSize; small: FitTextSize };
}>): Words[] {
  const { artifact, labels } = input;
  const rows = getVisibleReleaseIssueRowsFromInput(input);
  const getHeading = (label: "limitations" | "resolved" | "open"): Words => {
    return {
      text: labels[label],
      fit: { slotId: `labels.${label}`, fieldPath: ["labels", label] },
      fontSize,
      gap: label === "limitations" ? 0.5 : 1,
    };
  };
  const sections = (["resolved", "open"] as const).flatMap((state) => {
    const points = rows
      .filter(({ issue }) => {
        return issue.state === state;
      })
      .map((row) => {
        return _getPointWords({ row, fontSize });
      });
    return points.length > 0 ? [getHeading(state), ...points] : [];
  });
  const fit = { slotId: "artifact.label", fieldPath: ["artifact", "label"] };
  return [
    { text: artifact.label, fit, fontSize: title, gap: 0 },
    getHeading("limitations"),
    ...sections,
  ];
}

function _getSum(values: readonly number[]): number {
  return values.reduce((sum, value) => {
    return sum + value;
  }, 0);
}

/** The height of some words, with their lines moved together by a share. */
function _getHeight({
  words: { row, ascent, rise, leastRise, depth },
  tightness,
}: Readonly<{ words: Measured; tightness: number }>): number {
  const height = ascent + rise - tightness * (rise - leastRise) + depth;
  return row ? Math.max(2 * MARK_REACH, height) : height;
}

/**
 * Stacks the words from the top of the page down. The space between them
 * gives way first, and then the lines of long words move together.
 */
function _getStackFromWords(measured: readonly Measured[]): PageWords[] {
  const room = PAGE.height - 2 * PAGE_PADDING;
  const numGaps = _getSum(
    measured.map(({ gap }) => {
      return gap;
    }),
  );
  const getHeights = (tightness: number): number[] => {
    return measured.map((words) => {
      return _getHeight({ words, tightness });
    });
  };
  const least = GAP.least * numGaps;
  const [loose, tight] = [_getSum(getHeights(0)), _getSum(getHeights(1))];
  const tightness =
    loose + least <= room
      ? 0
      : Math.min(1, (loose + least - room) / Math.max(1, loose - tight));
  const heights = getHeights(tightness);
  const space = Math.min(GAP.most, (room - _getSum(heights)) / numGaps);
  return measured.map((words, index) => {
    const { ascent, rise, leastRise, depth, ...rest } = words;
    const top =
      PAGE.y +
      PAGE_PADDING +
      _getSum(heights.slice(0, index)) +
      space *
        _getSum(
          measured.slice(0, index + 1).map(({ gap }) => {
            return gap;
          }),
        );
    // Whole numbers keep a line and the mark it leaves on the same height.
    const baseline = Math.round(top + ascent);
    return {
      ...rest,
      ...COLUMNS[words.row ? "point" : "heading"],
      baseline,
      bottom: baseline + rise - tightness * (rise - leastRise) + depth,
    };
  });
}

/** The sizes of the title and of all other words on the page. */
function usePageSizes(input: Readonly<Input>): {
  title: FitTextSize;
  small: FitTextSize;
} {
  const { artifact, labels, issues } = input;
  const heading = {
    width: COLUMNS.heading.width,
    maxLines: 2,
    y: 12,
    bottom: 34,
  };
  const title = useRoomyType({
    step: "md",
    rooms: [{ ...heading, text: artifact.label, y: 16, bottom: 42 }],
  });
  const numPoints = getVisibleReleaseIssueRowsFromInput(input).length;
  const small = useRoomyType({
    step: numPoints <= FEW_POINTS ? "xs" : "3xs",
    rooms: [
      ...[labels.limitations, labels.resolved, labels.open].map((text) => {
        return { ...heading, text };
      }),
      ...issues.map(({ label }) => {
        return { ...heading, width: COLUMNS.point.width, text: label };
      }),
    ],
  });
  return { title: title.fontSize, small: small.fontSize };
}

/**
 * Where all words of the page stand, under the theme's own letters. Points
 * are grouped under the heading that tells their state, and a heading without
 * a point is left out.
 */
export function usePageLayout(input: Readonly<Input>): PageWords[] {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const sizes = usePageSizes(input);
  const measured = _getWords({ input, sizes }).map((words) => {
    const { text, fontSize, row } = words;
    const { width } = COLUMNS[row ? "point" : "heading"];
    const layout = getRoomyLabelLayout({
      text,
      width,
      fontSize,
      role,
      maxLines: MOST_PAGE_LINES,
    });
    const rise = layout ? getLastBaselineRise(layout) : 0;
    const lineHeight = role.lineHeight ?? CLOSEST_LINES;
    return {
      ...words,
      ascent: row ? MARK_REACH + MARK_TO_BASELINE : 0.8 * fontSize,
      rise,
      leastRise: rise * Math.min(1, CLOSEST_LINES / lineHeight),
      depth: layout ? getLastLineDepthFromLayout(layout) : 0.3 * fontSize,
    };
  });
  return _getStackFromWords(measured);
}
