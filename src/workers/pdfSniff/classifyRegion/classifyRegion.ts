import { propEq } from "@avandar/utils";
import { deriveColumns } from "../deriveColumns";
import { detectGraphicType } from "../detectGraphicType/detectGraphicType";
import { groupLines } from "../groupLines/groupLines";
import { parseRunInLabels } from "../parseRunInLabels/parseRunInLabels";
import type { GraphicType } from "../detectGraphicType/detectGraphicType";
import type {
  PdfRegionShape,
  RegionGeometry,
  TextItem,
  TextLine,
} from "../pdfSniff.types";

/** Public type for region classification. */
export type RegionClassification = {
  shape: PdfRegionShape;
  confidence: "high" | "medium" | "low";
  /** Human-readable reasons, shown beside the override control. */
  evidence: readonly string[];
  /**
   * What a graphic region was drawn as, when it is a graphic at all.
   *
   * The shape enum cannot carry this: every graphic kind is read by the same
   * extractor, so splitting the enum would change what is persisted for no
   * gain. It is here so the import UI can name what it found ("a line or area
   * chart") instead of describing it ("a graphic"), which is the difference
   * between a reason the user can act on and a label they cannot check.
   */
  graphicKind?: GraphicType;
};

/** Above this many words per line, the region is running prose. */
const PROSE_WORDS_PER_LINE = 6;

/** A label in a graphic is short. Longer text is a sentence. */
const MAX_GRAPHIC_LABEL_WORDS = 4;

function _isNumeric(text: string): boolean {
  return /^[$€£¥]?\s*-?[\d][\d,. ]*\s*%?$/u.test(text.trim());
}

/** A short caption: not a number, and no more than a few words. */
function _isShortGraphicLabel(text: string): boolean {
  return (
    !_isNumeric(text) &&
    text.trim().split(/\s+/u).length <= MAX_GRAPHIC_LABEL_WORDS
  );
}

function _classifyRuledGrid({
  region,
  lines,
  evidence,
}: {
  region: RegionGeometry;
  lines: readonly TextLine[];
  evidence: string[];
}): RegionClassification | null {
  /*
   * Ruling lines are a strong signal, but only together with the text they
   * are supposed to be ruling. `deriveColumns` is the same function
   * `extractGridTable` uses to decide where the columns are, so the
   * classifier and the extractor agree by construction.
   */
  const horizontalRules = region.rules.filter(
    propEq("orientation", "horizontal"),
  );
  const columns = deriveColumns(lines);
  const isRuled = horizontalRules.length >= 2 && lines.length >= 2;
  if (isRuled && columns.length >= 2) {
    evidence.push(
      `${region.rules.length} ruling lines, and ${lines.length} rows aligned in ${columns.length} columns.`,
    );
    return { shape: "grid_table", confidence: "high", evidence };
  }
  if (isRuled) {
    // Said out loud rather than dropped: the rules are the first thing a user
    // sees in the region, so the reason we discounted them belongs beside
    // whatever verdict follows.
    evidence.push(
      `${horizontalRules.length} horizontal ruling lines, but the text does not line up in columns underneath them, so they are borders or gridlines rather than a table's rules.`,
    );
  }
  return null;
}

function _classifyLabelledGraphic({
  region,
  numericCount,
  shortLabelCount,
  evidence,
}: {
  region: RegionGeometry;
  numericCount: number;
  shortLabelCount: number;
  evidence: string[];
}): RegionClassification {
  evidence.push(
    `${numericCount} numbers and ${shortLabelCount} short labels, scattered rather than tabulated.`,
  );
  const graphic = detectGraphicType(region);
  evidence.push(...graphic.evidence);
  return {
    shape: "labelled_graphic",
    // Marks that form a chart are a far stronger signal than word counts.
    confidence: graphic.kind === "unknown" ? "medium" : "high",
    evidence,
    graphicKind: graphic.kind,
  };
}

function _classifyProse({
  wordsPerLine,
  numericCount,
  evidence,
}: {
  wordsPerLine: number;
  numericCount: number;
  evidence: string[];
}): RegionClassification {
  evidence.push(
    `${Math.round(wordsPerLine)} words per line on average, ${numericCount} standalone numbers.`,
  );
  return {
    shape: "prose_measures",
    confidence: numericCount > 0 ? "medium" : "low",
    evidence,
  };
}

function _classifyGraphicOrProse({
  region,
  items,
  wordsPerLine,
  evidence,
}: {
  region: RegionGeometry;
  items: readonly TextItem[];
  wordsPerLine: number;
  evidence: string[];
}): RegionClassification {
  const numericItems = items.filter((item) => {
    return _isNumeric(item.text);
  });
  const shortLabels = items.filter((item) => {
    return _isShortGraphicLabel(item.text);
  });

  // A graphic is numbers and short captions with no columns and no sentences.
  if (
    numericItems.length >= 2 &&
    shortLabels.length >= 2 &&
    wordsPerLine < PROSE_WORDS_PER_LINE
  ) {
    return _classifyLabelledGraphic({
      region,
      numericCount: numericItems.length,
      shortLabelCount: shortLabels.length,
      evidence,
    });
  }

  if (wordsPerLine >= PROSE_WORDS_PER_LINE) {
    return _classifyProse({
      wordsPerLine,
      numericCount: numericItems.length,
      evidence,
    });
  }

  evidence.push(
    `${items.length} text items, ${numericItems.length} numeric, no clear structure.`,
  );
  return { shape: "prose_measures", confidence: "low", evidence };
}

/**
 * Decides which extractor should read a region, and says why.
 *
 * The evidence matters as much as the verdict. A user who disagrees needs to
 * see what we looked at before overriding, otherwise the dropdown is a guess
 * they have no basis to correct.
 */
export function classifyRegion(region: RegionGeometry): RegionClassification {
  const evidence: string[] = [];
  const lines = groupLines(region.textItems);
  const items = region.textItems.filter((item) => {
    return item.text.trim().length > 0;
  });

  if (items.length === 0) {
    return {
      shape: "prose_measures",
      confidence: "low",
      evidence: ["This region contains no text."],
    };
  }

  const ruledVerdict = _classifyRuledGrid({ region, lines, evidence });
  if (ruledVerdict !== null) {
    return ruledVerdict;
  }

  // Run-in labels under a heading are unambiguous when present.
  const blocks = parseRunInLabels(lines);
  if (blocks.length > 0) {
    evidence.push(
      `${blocks.length} labelled block${blocks.length === 1 ? "" : "s"} with run-in labels (${Object.keys(blocks[0]!.fields).join(", ")}).`,
    );
    return { shape: "repeating_blocks", confidence: "high", evidence };
  }

  const wordsPerLine =
    lines.reduce((sum, line) => {
      return sum + line.text.split(/\s+/u).length;
    }, 0) / Math.max(1, lines.length);

  return _classifyGraphicOrProse({ region, items, wordsPerLine, evidence });
}
