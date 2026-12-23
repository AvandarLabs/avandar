import { getStockTextLayoutFromSlot } from "../../../contracts/stockTextLayout/getStockTextLayoutFromSlot";
import { getTextLinesFromLayout } from "../../../primitives/FitText/wrapTextToLines";
import { STOCK_TEXT_CANVAS } from "../../../primitives/stockTextSlots";
import { getWrappedSlotFromHint } from "../../../textFit/textFitSlotHelpers";
import {
  CLEARANCE,
  INK,
  PAPER_INSET,
  PAPER_WIDTH,
  REPORT_COPY,
} from "./reportScene.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { StockTextRectangle } from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ReportPageBind.schema";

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

/** The tray's edges and the slot its label is written in. */
export type ReportTrayLayout = {
  left: number;
  right: number;
  mouthTop: number;
  lipTop: number;
  bottom: number;
  labelBaseline: number;
  labelBox: StockTextRectangle;
};

/** Everything about the report that no frame changes, in canvas units. */
export type ReportLayout = {
  /** Leading shared by every text that wraps. */
  lineHeight: number;
  header: StockTextRectangle & {
    titleBaseline: number;
    metaBaseline: number;
  };
  pages: ReportPageLayout[];
  pageHeight: number;
  /** The open frame the excerpts are bound into. */
  scaffold: StockTextRectangle;
  /** How far the assembled report drops into the tray. */
  travel: number;
  tray: ReportTrayLayout;
};

type LineCounts = {
  title: number;
  sections: Array<{ heading: number; body: number }>;
};

type LayoutOptions = Readonly<{ input: Input; role: ResolvedTypeStyle }>;

/** Vertical room the picture may use, short of the canvas edges. */
const STAGE = { top: 9, bottom: 591 } as const;
/** Bottom of a page that holds no text, so the next page or a lip covers it. */
const CONTACT_STRIP = 8;
/** Each page of a stack steps this far right of the page before it. */
const STACK_STEP = 12;
/** Space between the exposed faces of a spread. */
const SPREAD_GAP = 5;
/** Least height a page takes when the report leaves room for it. */
const ROOMY_PAGE_HEIGHT = 106;
/** Extra space above and below a page's text when there is room for it. */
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

const LABEL_SIZE = REPORT_COPY.destination.fontSize;
const TRAY_HEIGHT = Math.ceil(
  CONTACT_STRIP + CLEARANCE * 2 + LABEL_SIZE * (INK.above + INK.below),
);
/** The tallest assembled report that still leaves the shortest drop. */
const MAX_REPORT_HEIGHT =
  STAGE.bottom - STAGE.top - TRAY_HEIGHT + CONTACT_STRIP - TRAVEL.min;

function _getNumLines({
  text,
  copy,
  role,
}: Readonly<{
  text: string;
  copy: (typeof REPORT_COPY)[keyof typeof REPORT_COPY];
  role: ResolvedTypeStyle;
}>): number {
  const measured = getStockTextLayoutFromSlot(
    getWrappedSlotFromHint({
      ...copy,
      text,
      role,
      item: "report-page-bind",
      tokenPath: "text.graphic.data",
      x: 0,
      y: 0,
      normalizeWhitespace: true,
      breakLongWords: true,
    }),
  );
  // Text no font can draw is reported where it paints, not here.
  return measured.ok
    ? Math.max(1, getTextLinesFromLayout(measured.value).length)
    : 1;
}

function _getLineCounts({ input, role }: LayoutOptions): LineCounts {
  return {
    title: _getNumLines({
      text: input.reportTitle,
      copy: REPORT_COPY.title,
      role,
    }),
    sections: input.sections.map(({ heading, body }) => {
      return {
        heading: _getNumLines({
          text: heading,
          copy: REPORT_COPY.heading,
          role,
        }),
        body: _getNumLines({ text: body, copy: REPORT_COPY.body, role }),
      };
    }),
  };
}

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
  numLines: LineCounts["sections"][number];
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
  counts: LineCounts;
  overlap: number;
  lineHeight: number;
}>): ReportRows {
  const header = _getHeaderRows({ numTitleLines: counts.title, lineHeight });
  const pages = counts.sections.map((numLines) => {
    return _getPageRows({ numLines, lineHeight });
  });
  const leastPageHeight = Math.max(
    ...pages.map(({ height }) => {
      return height;
    }),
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
}: LayoutOptions): ReportRows & { overlap: number } {
  const counts = _getLineCounts({ input, role });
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
  const bottom = lipTop + TRAY_HEIGHT;
  const labelTop = lipTop + CONTACT_STRIP;
  return {
    left: TRAY.left,
    right: TRAY.right,
    mouthTop: lipTop - TRAY.mouthDepth,
    lipTop,
    bottom,
    labelBaseline: labelTop + CLEARANCE + LABEL_SIZE * INK.above,
    labelBox: {
      x: TRAY.left,
      y: labelTop,
      width: TRAY.right - TRAY.left,
      height: bottom - labelTop,
    },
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
  const looseLeft = left + (PAPER_WIDTH.bound - PAPER_WIDTH.loose) / 2;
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
}: LayoutOptions): ReportLayout {
  const rows = _getFittedRows({ input, role });
  const numPages = input.sections.length;
  const overlaps = (numPages - 1) * rows.overlap;
  const pageHeight = Math.max(
    rows.leastPageHeight,
    Math.min(
      Math.max(ROOMY_PAGE_HEIGHT, rows.leastPageHeight + MAX_AIR * 2),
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
      x: left,
      y: top,
      width: PAPER_WIDTH.bound,
      height: rows.header.height,
      titleBaseline: top + rows.header.titleBaseline,
      metaBaseline: top + rows.header.metaBaseline,
    },
    pages: _getPages({ ...placement, rows, pageHeight, reportHeight }),
    pageHeight,
    scaffold: {
      x: left,
      y: top + rows.header.height,
      width: PAPER_WIDTH.bound,
      height: reportHeight - rows.header.height,
    },
    travel,
    tray: _getTray(top + reportHeight + travel - CONTACT_STRIP),
  };
}
