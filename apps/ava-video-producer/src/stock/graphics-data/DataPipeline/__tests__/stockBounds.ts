/*
 * What one drawn stock frame may never do under any theme: paint past the edge
 * of the canvas, run two texts into each other, or show a part so faintly on
 * its first frame that nobody sees it. Shared by the tests of DataPipeline,
 * EventBus, DotMatrix and CapabilityMatrix.
 */
import {
  getDrawnStockPaintFromMarkup,
  type DrawnText,
} from "../../../../../tests/helpers/getDrawnStockPaintFromMarkup/getDrawnStockPaintFromMarkup";
import {
  makeStockTextExtremes,
  type StockThemeExtreme,
} from "../../../../../tests/helpers/stockThemeExtremes/stockThemeExtremes";
import { ARIAL_ADVANCES } from "../../../../textMetrics/compatibility/ClassicTextMetrics/arialAdvances.constants";
import { getLetterBoxFromDrawnText } from "../../../presets/PrivateCaseConversation/__tests__/getLetterBoxFromDrawnText";
import {
  doBoxesMeet,
  makeClassicExtreme,
  SHAPES,
  THEME_ROWS,
  type InkBox,
  type StockDrawing,
} from "./stockDrawing";

/** The rows that move differently from Classic, and the built-in themes. */
export const MOTION_ROWS: readonly StockThemeExtreme[] = THEME_ROWS.filter(
  ({ patches }) => {
    return patches.length === 0 || JSON.stringify(patches).includes("motion");
  },
);

/** A halo that glows far past its own disc. */
export const BLURRED_HALO = makeClassicExtreme("blurred-halo", {
  effect: { halo: { spread: 5, blur: 12, opacity: 0.3 } },
});

/** Every text style of a graphic set as loosely as a theme editor would. */
const TRACKED_TEXT = makeClassicExtreme("tracked", {
  text: {
    graphic: Object.fromEntries(
      [
        ...["eyebrow", "heading", "title", "body", "label", "detail"],
        ...["caption", "question", "cardTitle", "itemLabel", "note"],
        ...["pill", "meta", "figure", "data"],
      ].map((role) => {
        return [role, { letterSpacing: 0.125 }];
      }),
    ),
  },
});

/** Loose letters at Classic's sizes, and with one type step set larger. */
export function makeTrackedExtremes(
  fontSizeSteps: Parameters<typeof makeStockTextExtremes>[0]["fontSizeSteps"],
): StockThemeExtreme[] {
  const sizes = makeStockTextExtremes({ fontSizeSteps });
  return [
    TRACKED_TEXT,
    ...sizes,
    ...sizes.map(({ name, themeId, patches }) => {
      return {
        name: `tracked-${name}`,
        themeId,
        patches: [...TRACKED_TEXT.patches, ...patches],
      };
    }),
  ];
}

const CANVAS: InkBox = { left: 0, top: 0, right: 960, bottom: 600 };

/** The advance of every printable ASCII letter in Courier New. */
const COURIER_ADVANCE = 0.601;

/**
 * Where one line in Arial or Courier paints, from the advances of its own face.
 * The paint reader takes every such text for Arial and rounds each letter up,
 * which makes capitals in Courier look wider than they are.
 */
function _getOwnFaceSpan({
  text,
  lines,
  fontSize,
  attributes,
}: Readonly<DrawnText>): { left: number; right: number } | undefined {
  const family = attributes["font-family"] ?? "";
  if (lines.length !== 1 || !/^(Arial|'Courier New')/u.test(family)) {
    return undefined;
  }
  const letters = Array.from(text);
  const spacing = Number(attributes["letter-spacing"] ?? 0);
  const ink =
    letters.reduce((total, letter) => {
      return (
        total +
        fontSize *
          (family.startsWith("Arial")
            ? (ARIAL_ADVANCES[letter] ?? 1.1)
            : COURIER_ADVANCE)
      );
    }, 0) +
    spacing * (letters.length - 1);
  // A browser also spaces the last letter from the nothing behind it.
  const share = { start: 0, middle: 0.5, end: 1 }[
    attributes["text-anchor"] as "start" | "middle" | "end"
  ];
  const left = Number(attributes.x) - share * (ink + spacing);
  return { left, right: left + ink };
}

/** The letters of every visible text, letter spacing included. */
export function getLetters({
  markup,
}: Pick<StockDrawing, "markup">): Array<InkBox & { label: string }> {
  return getDrawnStockPaintFromMarkup(markup).texts.map((drawn) => {
    // Its own words, and not the name of the picture around it.
    const label = drawn.text;
    const box = getLetterBoxFromDrawnText({ ...drawn, label });
    const { left, top, right, bottom } = box;
    return { label, left, top, right, bottom, ..._getOwnFaceSpan(drawn) };
  });
}

/** Everything one frame paints that the edge of the canvas cuts. */
export function getCutPaint(drawing: Readonly<StockDrawing>): string[] {
  const shapes = drawing
    .all(SHAPES)
    .filter((shape) => {
      const isGround = shape.getAttribute("width") === "960";
      const isInert = shape.closest("defs, clipPath") !== null;
      return !isGround && !isInert && drawing.opacity(shape) > 0;
    })
    .map((shape) => {
      return { label: shape.outerHTML.slice(0, 90), ...drawing.ink(shape)! };
    });
  return [...shapes, ...getLetters(drawing)].flatMap((paint) => {
    const isInside =
      paint.left >= CANVAS.left &&
      paint.top >= CANVAS.top &&
      paint.right <= CANVAS.right &&
      paint.bottom <= CANVAS.bottom;
    return isInside ? [] : [JSON.stringify(paint)];
  });
}

/** Every pair of texts whose letters meet in one frame. */
export function getMeetingTexts(drawing: Readonly<StockDrawing>): string[] {
  const letters = getLetters(drawing);
  return letters.flatMap((first, index) => {
    return letters.slice(index + 1).flatMap((second) => {
      return doBoxesMeet(first, second)
        ? [`${first.label} meets ${second.label}`]
        : [];
    });
  });
}

/** The least a part shows on the first frame that paints it at all. */
const LEAST_FIRST_OPACITY = 0.3;

/**
 * Parts that are nearly invisible on the first quarter frame that paints them,
 * as a theme's curve or length leaves them when nothing holds the cue.
 */
export function getFaintArrivals({
  frames,
  selector,
  read,
}: Readonly<{
  frames: readonly number[];
  selector: string;
  read: (frame: number) => StockDrawing;
}>): string[] {
  const seen = new Set<number>();
  return frames.flatMap((frame) => {
    const drawing = read(frame);
    return drawing.all(selector).flatMap((part, index) => {
      const opacity = drawing.opacity(part);
      if (opacity === 0 || seen.has(index)) {
        return [];
      }
      seen.add(index);
      return opacity < LEAST_FIRST_OPACITY
        ? [`part ${index} at f${frame}: ${opacity}`]
        : [];
    });
  });
}
