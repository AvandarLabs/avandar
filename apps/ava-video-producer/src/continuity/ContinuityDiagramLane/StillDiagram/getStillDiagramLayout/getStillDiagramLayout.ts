import { getStillLabelLayout } from "../getStillLabelLayout/getStillLabelLayout";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { ContinuityAnchor } from "../../../continuitySchema/continuitySchema";
import type { StillLabelLayout } from "../getStillLabelLayout/getStillLabelLayout";

/** The most of a card's inner height, or width, its label may take. */
const LABEL_SHARE = 0.3;

/** Where a still diagram's label and picture stand inside its card. */
export type StillDiagramLayout = {
  /** The label's corner and width, in pixels from the card's corner. */
  label: StillLabelLayout & Readonly<{ x: number; y: number; width: number }>;
  /** Room for the picture, in pixels from the card's corner. */
  picture: ContinuityAnchor;
};

type LayoutOptions = {
  label: string;
  /** Leave it out for a label above the picture. */
  labelSide?: "left";
  role: Readonly<ResolvedTypeStyle>;
  card: Readonly<{ width: number; height: number }>;
  /** Room at the card's sides, and between the label and the picture. */
  padding: Readonly<{ x: number; y: number }>;
  gap: number;
};

/**
 * Places a still diagram's label above its picture, or to the left of it,
 * inside one card, so that neither can leave it, whatever type a theme sets.
 */
export function getStillDiagramLayout({
  label,
  labelSide,
  role,
  card,
  padding,
  gap,
}: Readonly<LayoutOptions>): StillDiagramLayout {
  const { x, y } = padding;
  const width = card.width - 2 * x;
  const height = card.height - 2 * y;
  if (labelSide === "left") {
    const column = width * LABEL_SHARE;
    const room = { width: column, height };
    return {
      label: {
        ...getStillLabelLayout({ label, role, room }),
        x,
        y,
        width: column,
      },
      picture: { x: x + column + gap, y, width: width - column - gap, height },
    };
  }
  const room = { width, height: height * LABEL_SHARE };
  const fitted = getStillLabelLayout({ label, role, room });
  const top = fitted.lines.length * fitted.fontSize * fitted.lineHeight + gap;
  return {
    label: { ...fitted, x, y, width },
    picture: { x, y: y + top, width, height: height - top },
  };
}
