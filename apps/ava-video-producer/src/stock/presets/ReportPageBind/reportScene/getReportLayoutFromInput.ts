import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getPageNumberSizeFromRole } from "./getPageNumberSizeFromRole";
import {
  getReportLineCountsFromInput,
  type ReportLineCounts,
} from "./getReportLineCountsFromInput";
import {
  CLEARANCE,
  CONTACT_STRIP,
  INK,
  PAPER_INSET,
  PAPER_WIDTH,
  REPORT_COPY,
} from "./reportScene.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../ReportPageBind.schema";
import { prop } from "@avandar/utils";

type Point = { x: number; y: number };

/** One page's two resting places and its own text baselines. */
export type ReportPageLayout = {
  /** Where the excerpt lies before it is bound. */
  loose: Point;
  /** Where the page sits in the assembled report. */
  bound: Point;
  headingBaseline: number;
  bodyBaseline: number;
};

/** The tray's edges, and the baseline of the label on its front. */
export type ReportTrayLayout = {
  left: number;
  right: number;
  /** Far edge of the opening. */
  mouthTop: number;
  /** Near edge of the opening once the lip has closed. */
  lipTop: number;
  /** Near edge of the opening until then, below the landed report. */
  frontTop: number;
  bottom: number;
  labelBaseline: number;
};

/** Everything about the report that no frame changes, in canvas units. */
export type ReportLayout = {
  /** Leading shared by every text that wraps. */
  lineHeight: number;
  header: {
    /** Left edge before and after the strip widens to the bound report. */
    x: { loose: number; bound: number };
    y: number;
    height: number;
    titleBaseline: number;
    metaBaseline: number;
  };
  pages: ReportPageLayout[];
  pageHeight: number;
  /** Type size of the page numbers. */
  numberSize: number;
  /** Height of the header and every bound page together. */
  reportHeight: number;
  /** How far the assembled report drops into the tray. */
  travel: number;
  tray: ReportTrayLayout;
};

type LayoutOptions = { input: Input; role: ResolvedTypeStyle };

/** Vertical room the picture may use, short of the canvas edges. */
const STAGE = { top: 6, bottom: 594 } as const;
/** Each page of a stack steps this far right of the page before it. */
const STACK_STEP = 12;
/** Space between the exposed faces of a spread. */
const SPREAD_GAP = 5;
/** Height a page takes when its copy needs less and the report has room. */
const ROOMY_PAGE_HEIGHT = 106;
/** Most extra space above a page's text. */
const MAX_AIR = 6;
/** Shortest and longest drop into the tray. */
const TRAVEL = { min: 24, max: 64 } as const;
/** Share of the unused height a report spends on a longer drop. */
const TRAVEL_SHARE = 0.4;
/** Widest space between loose excerpts. */
const MAX_LOOSE_GAP = 27;
/** How far each loose excerpt lies from the middle of the frame. */
const LOOSE_SHIFTS = [-21, 21, -9] as const;
/** The tray's outer edges and the depth of its opening. */
const TRAY = { left: 48, right: 912, mouthDepth: 9 } as const;
/**
 * Space between the landed report and the open tray's front. It is wider than
 * both outlines at their heaviest, so only the closing lip bridges it.
 */
const OPEN_GAP = 8;

const LABEL_SIZE = REPORT_COPY.destination.fontSize;
const TRAY_HEIGHT = Math.ceil(
  CONTACT_STRIP +
    OPEN_GAP +
    CLEARANCE * 2 +
    LABEL_SIZE * (INK.above + INK.below),
);
/** The tallest assembled report that still leaves the shortest drop. */
const MAX_REPORT_HEIGHT =
  STAGE.bottom - STAGE.top - TRAY_HEIGHT + CONTACT_STRIP - TRAVEL.min;

/** Distance between baselines of two texts set directly under each other. */
function _getBaselineGap({
  above,
  below,
}: Readonly<{ above: number; below: number }>): number {
  return above * INK.below + CLEARANCE + below * INK.above;
}

/** Baselines and height of the header strip, from its own top edge. */
function _getHeaderRows({
  numTitleLines,
  lineHeight,
}: Readonly<{ numTitleLines: number; lineHeight: number }>) {
  const { title, byline } = REPORT_COPY;
  const titleBaseline = PAPER_INSET.y + title.fontSize * INK.above;
  const metaBaseline =
    titleBaseline +
    (numTitleLines - 1) * title.fontSize * lineHeight +
    _getBaselineGap({ above: title.fontSize, below: byline.fontSize });
  return {
    titleBaseline,
    metaBaseline,
    height: Math.ceil(
      metaBaseline + byline.fontSize * INK.below + PAPER_INSET.y,
    ),
  };
}

/** Baselines from a page's origin, and the least height that holds them. */
function _getPageRows({
  numLines,
  lineHeight,
}: Readonly<{
  numLines: ReportLineCounts["sections"][number];
  lineHeight: number;
}>) {
  const { heading, body } = REPORT_COPY;
  const headingBaseline = heading.fontSize * INK.above;
  const bodyBaseline =
    headingBaseline +
    (numLines.heading - 1) * heading.fontSize * lineHeight +
    _getBaselineGap({ above: heading.fontSize, below: body.fontSize });
  const lastBaseline =
    bodyBaseline + (numLines.body - 1) * body.fontSize * lineHeight;
  return {
    headingBaseline,
    bodyBaseline,
    height: Math.ceil(
      PAPER_INSET.y +
        lastBaseline +
        body.fontSize * INK.below +
        CLEARANCE +
        CONTACT_STRIP,
    ),
  };
}

/** How far each page reaches over the one before it. A gap is negative. */
function _getPageOverlap(finalView: Input["finalView"]): number {
  return finalView === "stack" ? CONTACT_STRIP : -SPREAD_GAP;
}

type ReportRows = {
  lineHeight: number;
  header: ReturnType<typeof _getHeaderRows>;
  pages: Array<ReturnType<typeof _getPageRows>>;
  leastPageHeight: number;
  leastHeight: number;
};

function _getReportRows({
  counts,
  overlap,
  lineHeight,
}: Readonly<{
  counts: ReportLineCounts;
  overlap: number;
  lineHeight: number;
}>): ReportRows {
  const header = _getHeaderRows({ numTitleLines: counts.title, lineHeight });
  const pages = counts.sections.map((numLines) => {
    return _getPageRows({ numLines, lineHeight });
  });
  const leastPageHeight = Math.max(
    ...pages.map(prop("height")),
  );
  return {
    lineHeight,
    header,
    pages,
    leastPageHeight,
    leastHeight:
      header.height +
      pages.length * leastPageHeight -
      (pages.length - 1) * overlap,
  };
}

/**
 * Rows at the theme's leading, or at the widest leading that still fits when
 * the longest accepted copy would not leave the report room to drop.
 */
function _getFittedRows({
  input,
  role,
}: Readonly<LayoutOptions>): ReportRows & { overlap: number } {
  const counts = getReportLineCountsFromInput({ input, role });
  const overlap = _getPageOverlap(input.finalView);
  const getRows = (lineHeight: number) => {
    return { ..._getReportRows({ counts, overlap, lineHeight }), overlap };
  };
  const authored = getRows(role.lineHeight ?? 1.3);
  if (authored.leastHeight <= MAX_REPORT_HEIGHT) {
    return authored;
  }
  // Height grows in step with leading, apart from one rounding per paper.
  const flat = getRows(0).leastHeight;
  const heightPerLeading = (authored.leastHeight - flat) / authored.lineHeight;
  const room = MAX_REPORT_HEIGHT - flat - (input.sections.length + 1);
  return getRows(room / heightPerLeading);
}

function _getTray(lipTop: number): ReportTrayLayout {
  const frontTop = lipTop + CONTACT_STRIP + OPEN_GAP;
  return {
    left: TRAY.left,
    right: TRAY.right,
    mouthTop: lipTop - TRAY.mouthDepth,
    lipTop,
    frontTop,
    bottom: lipTop + TRAY_HEIGHT,
    labelBaseline: frontTop + CLEARANCE + LABEL_SIZE * INK.above,
  };
}

/** Where the assembled report starts, drops to, and is centered around. */
function _getPlacement({
  reportHeight,
  input,
}: Readonly<{ reportHeight: number; input: Input }>) {
  const travel = Math.round(
    Math.min(
      TRAVEL.max,
      TRAVEL.min + (MAX_REPORT_HEIGHT - reportHeight) * TRAVEL_SHARE,
    ),
  );
  const pictureHeight = travel + reportHeight - CONTACT_STRIP + TRAY_HEIGHT;
  const step = input.finalView === "stack" ? STACK_STEP : 0;
  const reportWidth = PAPER_WIDTH.bound + step * (input.sections.length - 1);
  return {
    travel,
    step,
    left: (STOCK_TEXT_CANVAS.width - reportWidth) / 2,
    top: Math.floor((STAGE.top + STAGE.bottom - pictureHeight) / 2),
  };
}

/** Left edge of a paper centered on the bound report before it widens. */
function _getLooseLeft(boundLeft: number): number {
  return boundLeft + (PAPER_WIDTH.bound - PAPER_WIDTH.loose) / 2;
}

type PagePlacement = ReturnType<typeof _getPlacement> & {
  rows: ReportRows & { overlap: number };
  pageHeight: number;
  reportHeight: number;
};

function _getPages(options: Readonly<PagePlacement>): ReportPageLayout[] {
  const { rows, pageHeight, reportHeight, left, top, step } = options;
  const looseGap = Math.min(
    MAX_LOOSE_GAP,
    (STAGE.bottom - top - reportHeight) / rows.pages.length,
  );
  const looseLeft = _getLooseLeft(left);
  const firstTop = top + rows.header.height;
  return rows.pages.map(({ headingBaseline, bodyBaseline, height }, index) => {
    const paperTop = firstTop + index * (pageHeight - rows.overlap);
    const air = Math.min(MAX_AIR, (pageHeight - height) / 2);
    return {
      bound: {
        x: left + index * step + PAPER_INSET.x,
        y: paperTop + PAPER_INSET.y,
      },
      loose: {
        x: looseLeft + LOOSE_SHIFTS[index] + PAPER_INSET.x,
        y: paperTop + (index + 1) * looseGap + PAPER_INSET.y,
      },
      headingBaseline: headingBaseline + air,
      bodyBaseline: bodyBaseline + air,
    };
  });
}

/**
 * Lays out the whole report for one input and type role: header strip, both
 * resting places of every page, the drop and the tray. `useReportScene`
 * measures the copy here once, and no frame changes the result.
 */
export function getReportLayoutFromInput({
  input,
  role,
}: Readonly<LayoutOptions>): ReportLayout {
  const rows = _getFittedRows({ input, role });
  const numPages = input.sections.length;
  const overlaps = (numPages - 1) * rows.overlap;
  const pageHeight = Math.max(
    rows.leastPageHeight,
    Math.min(
      ROOMY_PAGE_HEIGHT,
      Math.floor(
        (MAX_REPORT_HEIGHT - rows.header.height + overlaps) / numPages,
      ),
    ),
  );
  const reportHeight = rows.header.height + numPages * pageHeight - overlaps;
  const placement = _getPlacement({ reportHeight, input });
  const { left, top, travel } = placement;
  return {
    lineHeight: rows.lineHeight,
    header: {
      x: { loose: _getLooseLeft(left), bound: left },
      y: top,
      height: rows.header.height,
      titleBaseline: top + rows.header.titleBaseline,
      metaBaseline: top + rows.header.metaBaseline,
    },
    pages: _getPages({ ...placement, rows, pageHeight, reportHeight }),
    pageHeight,
    numberSize: getPageNumberSizeFromRole({
      role,
      pageHeight,
      numPages,
    }),
    reportHeight,
    travel,
    tray: _getTray(top + reportHeight + travel - CONTACT_STRIP),
  };
}
