import { getLetterSpacingFromTypeStyle } from "../../graphics-common/getLetterSpacingFromTypeStyle";
import { getLineAdvancesFromLayout } from "../../primitives/LabelInRoom/getLineAdvancesFromLayout";
import { ARIAL_INK } from "./arialInk.constants";
import type { StockTextLayout } from "../../contracts/stockTextLayout/stockTextLayout.types";

/** The box around the ink of one letter. */
export type LetterBox = {
  left: number;
  top: number;
  right: number;
  bottom: number;
};

/** A letter's advance and ink, as shares of the type size. */
type LetterShape = LetterBox & { advance: number };

type ClassicLayout = StockTextLayout & { profile: "classic" };

/** The distance of lines a theme that names none gets. */
const DEFAULT_LINE_HEIGHT = 1.3;
/** The weight from which on a browser takes a bolder Arial. */
const BOLD_WEIGHT = 600;
/** Room for accents over a letter, and for what hangs under any letter. */
const ANY_LETTER = { top: -1, bottom: 0.3 };
/** Marks that hang under their letter, such as a cedilla. */
const MARKS_BELOW = /[\u0316-\u0333\u0339-\u033c\u0345]/;

const LETTERS: Intl.Segmenter = new Intl.Segmenter("und", {
  granularity: "grapheme",
});

/** An accented letter has the ink of its plain one, and room for its marks. */
function _getArialShape(letter: string): LetterShape | undefined {
  const [plain, ...marks] = Array.from(letter.normalize("NFD"));
  const ink = ARIAL_INK[plain];
  if (!ink) {
    return undefined;
  }
  const [advance, left, top, right, bottom] = ink.map((share) => {
    return share / 1000;
  });
  const hasMarks = marks.length > 0;
  return {
    advance,
    left,
    right,
    top: hasMarks ? ANY_LETTER.top : top,
    bottom: MARKS_BELOW.test(marks.join("")) ? ANY_LETTER.bottom : bottom,
  };
}

/** Reads the shape of any letter of a label without glyph measurements. */
function _getShapeReader(
  layout: Readonly<ClassicLayout>,
): (letter: string) => LetterShape {
  const { role, fontSize } = layout.slot;
  const isArial =
    role.fontId === "arial" && Number(role.fontWeight ?? 0) < BOLD_WEIGHT;
  return (letter) => {
    const shape = isArial ? _getArialShape(letter) : undefined;
    if (shape) {
      return shape;
    }
    const [{ width }] = getLineAdvancesFromLayout({
      ...layout,
      lines: [letter],
    });
    const advance = width / fontSize;
    return { advance, left: 0, right: advance, ...ANY_LETTER };
  };
}

function _getClassicLetterBoxes(layout: Readonly<ClassicLayout>): LetterBox[] {
  const { role, fontSize, x, y } = layout.slot;
  const spacing = getLetterSpacingFromTypeStyle({ style: role, fontSize }) ?? 0;
  const pitch = fontSize * (role.lineHeight ?? DEFAULT_LINE_HEIGHT);
  const getShape = _getShapeReader(layout);
  return layout.lines.flatMap((line, index) => {
    const baseline = y + index * pitch;
    const letters = Array.from(LETTERS.segment(line), ({ segment }) => {
      return { shape: getShape(segment), isBlank: segment.trim() === "" };
    });
    return letters.flatMap(({ shape, isBlank }, position) => {
      const start = letters
        .slice(0, position)
        .reduce((sum, { shape: { advance } }) => {
          return sum + advance * fontSize + spacing;
        }, x);
      return isBlank
        ? []
        : [
            {
              left: start + shape.left * fontSize,
              top: baseline + shape.top * fontSize,
              right: start + shape.right * fontSize,
              bottom: baseline + shape.bottom * fontSize,
            },
          ];
    });
  });
}

/**
 * The ink of every letter of a measured label that starts at its place, for
 * telling on which frame something moving is clear of all of them. A bundled
 * font brings its glyphs, and Arial's are known. Other letters get a box they
 * stay within.
 */
export function getLetterBoxesFromLayout(
  layout: Readonly<StockTextLayout>,
): LetterBox[] {
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     Classic text comes without the glyphs that a bundled font measures. */
  if (layout.profile === "classic") {
    return _getClassicLetterBoxes(layout);
  }
  const { slot } = layout;
  const { lines } = layout.layout;
  const outline = (slot.role.strokeWidth ?? 0) / 2;
  return lines.flatMap(({ run, baseline }) => {
    const y = slot.y + baseline - lines[0].baseline;
    return run.graphemes.flatMap(({ inkBounds }) => {
      return inkBounds
        ? [
            {
              left: slot.x + inkBounds.xMin - outline,
              top: y + inkBounds.yMin - outline,
              right: slot.x + inkBounds.xMax + outline,
              bottom: y + inkBounds.yMax + outline,
            },
          ]
        : [];
    });
  });
}
