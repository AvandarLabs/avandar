import type { Input } from "./ProvenancePeelback.schema";

/** Where the link meets a sheet, from the sheet's top, and what is there. */
export type CitationTarget = {
  kind: "excerpt" | "title" | "edge";
  y: number;
};

/** The middle of a 14 unit heading whose baseline is at 26. */
const TITLE_Y = 21;
/** Just under the first line of the excerpt. */
const UNDERLINE_Y = 96;

/**
 * What the link points at in the selected source: the underline of its
 * excerpt, its heading when it has no excerpt, or the bare edge of a sheet
 * without either. `FocalCitation`, `PassageMark` and
 * `CitationUnderline` meet there.
 */
export function getCitationTargetFromSource({
  title,
  excerpt,
}: Readonly<Input["sources"][number]>): CitationTarget {
  if (excerpt.trim() !== "") {
    return { kind: "excerpt", y: UNDERLINE_Y };
  }
  return title.trim() === ""
    ? { kind: "edge", y: UNDERLINE_Y }
    : { kind: "title", y: TITLE_Y };
}
