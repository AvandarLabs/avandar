import { getLastBaselineRise } from "../../../primitives/LabelInRoom/getLastBaselineRise";
import { getLastLineDepthFromLayout } from "../../../primitives/LabelInRoom/getLastLineDepthFromLayout";
import { getLetterReachFromLayout } from "../../../primitives/LabelInRoom/getLetterReachFromLayout";
import { getPaintedLabelLayout } from "../../../primitives/LabelInRoom/getPaintedLabelLayout";
import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { TextFitHint } from "../../../textFit/textFit.types";
import type { ReactNode } from "react";

type StackedLabel = {
  text: string;
  fontSize: FitTextSize;
  maxLines: number;
  /** The most height it gets, whatever line height a theme names. */
  height: number;
  fit: TextFitHint;
};

type Props = {
  labels: readonly StackedLabel[];
  x: number;
  width: number;
  anchor: "start" | "end";
  /** The room they share. */
  top: number;
  bottom: number;
  /** Their middle stands here, as far as the room allows. */
  middle: number;
};

/** The room between two of them. */
const GAP = 7;

type MeasuredLabel = {
  /** What the label reaches over its first baseline, and all it takes. */
  above: number;
  height: number;
  /** The room under its first baseline. */
  depth: number;
};

/** The room a label takes. Its lines are the same wherever it stands. */
function _measureLabel({
  height,
  ...room
}: Readonly<
  Omit<Parameters<typeof getPaintedLabelLayout>[0], "bottom"> & {
    height: number;
  }
>): MeasuredLabel {
  const { fontSize, y } = room;
  const depth = height - fontSize;
  const layout = getPaintedLabelLayout({ ...room, bottom: y + depth });
  if (!layout) {
    return { depth, above: fontSize, height: fontSize };
  }
  const { above } = getLetterReachFromLayout(layout);
  const below =
    getLastBaselineRise(layout) + getLastLineDepthFromLayout(layout);
  return { depth, above, height: above + below };
}

/**
 * Labels right under each other, however many lines each one takes, with
 * their common middle beside what they name. Use it where a name and its
 * amount, or a person and what they do, belong to one place on the scene.
 */
export function LabelStack({
  labels,
  top,
  bottom,
  middle,
  ...column
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const rows = labels.map(({ height, ...label }) => {
    const measured = { ...label, ...column, role, height, y: middle };
    return { label, ..._measureLabel(measured) };
  });
  const fullHeight = rows.reduce(
    (sum, { height }) => {
      return sum + height;
    },
    GAP * (rows.length - 1),
  );
  const start = Math.max(
    top,
    Math.min(middle - fullHeight / 2, bottom - fullHeight),
  );
  return rows.map(({ label, above, depth }, index) => {
    const y = rows.slice(0, index).reduce((sum, { height }) => {
      return sum + height + GAP;
    }, start + above);
    return (
      <LabelInRoom
        key={label.fit.slotId}
        {...{ ...label, ...column, y }}
        bottom={y + depth}
      />
    );
  });
}
