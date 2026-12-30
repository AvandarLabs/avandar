import { TiltedWindowLayout } from "./TiltedWindowLayout";
import { WindowTextWidth } from "./WindowTextWidth";
import { HEADLINE_BOX } from "./windowTilt";
import type { ResolvedVideoSemantic } from "../../videoTheme/videoTheme.types";
import type { Rect } from "../layout/SceneGeometry";
import type { TiltedWindowSceneProps } from "../scenes.types";

/** How the line that names a shot is placed and sized, against the height. */
const CHAPTER = {
  heightFraction: 0.037,
  minFontSize: 18,
  /** The height of its row, as a multiple of its font size. */
  row: 1.25,
  /** Where it stands above a pair, clear of the labels. */
  top: 0.022,
  /**
   * The highest a row below a pair may start: a joined card reaches nearly
   * this far down while it turns.
   */
  highestBelowPair: 0.885,
  /** The ground around it where it stands on a picture. */
  platePadding: 0.022,
};

/** How `WindowFootnote` stands in the frame, for text above it to clear. */
const FOOTNOTE = {
  /** Its distance from the frame's lower edge, in pixels. */
  bottom: 40,
  /** The height of one of its rows, as a multiple of its font size. */
  row: 1.6,
};

type ChapterFit = { fontSize: number; width: number; fits: boolean };

type ChapterLayoutOptions = Pick<
  TiltedWindowSceneProps,
  "enter" | "footnote" | "layout" | "showPairMetrics"
> & {
  chapter: string;
  room: number;
  width: number;
  height: number;
  text: ResolvedVideoSemantic["text"];
  footnoteSize: number;
};

function _fitChapter({
  chapter,
  room,
  height,
  text,
}: Readonly<
  Pick<ChapterLayoutOptions, "chapter" | "room" | "height" | "text">
>): ChapterFit {
  const role = text.stage.windowHeadline;
  const requested = Math.round(height * CHAPTER.heightFraction);
  const natural = WindowTextWidth.getPaintedWidth({
    line: chapter,
    fontSize: requested,
    role,
  });
  const fontSize =
    natural <= room
      ? requested
      : Math.max(CHAPTER.minFontSize, Math.floor((requested * room) / natural));
  const width = WindowTextWidth.getPaintedWidth({
    line: chapter,
    fontSize,
    role,
  });
  return { fontSize, width, fits: width <= room };
}

/** The footnote's width, up to the frame's edge, and the height of its rows. */
function _getFootnoteSize({
  footnote,
  footnoteSize,
  width,
  text,
}: Readonly<
  Pick<ChapterLayoutOptions, "footnote" | "footnoteSize" | "width" | "text">
>): { width: number; height: number } {
  const line = footnote ?? "";
  const natural = WindowTextWidth.getLabelWidth({
    line,
    fontSize: footnoteSize,
    role: text.stage.sceneBody,
  });
  const room = width * (1 - HEADLINE_BOX.x);
  const rows = Math.max(1, Math.ceil(natural / room));
  return {
    width: Math.min(natural, room),
    height: rows * footnoteSize * FOOTNOTE.row,
  };
}

function _getChapterLayout({
  enter,
  layout,
  showPairMetrics,
  width,
  height,
  ...options
}: Readonly<ChapterLayoutOptions>): {
  fontSize: number;
  row: Rect;
  plate: Rect | undefined;
} {
  const { fontSize, width: chapterWidth } = _fitChapter({ height, ...options });
  const footnote = _getFootnoteSize({ width, ...options });
  const rowHeight = fontSize * CHAPTER.row;
  const below = height - FOOTNOTE.bottom - footnote.height - rowHeight;
  const isAbove =
    layout === "pair" &&
    (TiltedWindowLayout.hasPairMetrics({ showPairMetrics }) ||
      below < height * CHAPTER.highestBelowPair);
  const x = width * HEADLINE_BOX.x;
  const row = {
    x,
    y: isAbove ? height * CHAPTER.top : below,
    width: chapterWidth,
    height: rowHeight,
  };
  const padding = height * CHAPTER.platePadding;
  return {
    fontSize,
    row,
    // A pull-back opens with its picture under this corner.
    plate:
      enter?.kind === "pull-back"
        ? {
            x: 0,
            y: row.y - padding,
            width: x + Math.max(chapterWidth, footnote.width) + padding,
            height: height - row.y + padding,
          }
        : undefined,
  };
}

/**
 * How the line that names a shot is sized and placed. `WindowChapter` draws
 * with it, and `evaluateBarOrWindowShot` runs it as the chapter check.
 */
export const WindowChapterLayout = {
  /**
   * The size and width of the line, shrunk to its room when needed. `fits` is
   * false when it is too long even at its smallest size.
   */
  fitChapter: _fitChapter,
  /**
   * Where the line stands, and the ground behind it and the footnote in a shot
   * whose picture starts out under them.
   */
  getChapterLayout: _getChapterLayout,
};
