import { normalizeFiniteRange } from "../../../numeric/normalizeFiniteRange/normalizeFiniteRange";
import { getAnchorLabels } from "./getAnchorLabels";
import { getVerticalPlan, type VerticalPlan } from "./getVerticalPlan";
import { measureCopy, type MeasuredCopy } from "./measureCopy";
import { SAFE_LINE_HEIGHT } from "./textMeasureHelpers";
import {
  placeAnchorLabel,
  placeAxisEnd,
  placeContext,
  placeReference,
  placeTextAtTop,
  type PlacedAnchorLabel,
  type PlacedReference,
} from "./textPlacementHelpers";
import { HEADER, RULER } from "./uncertaintyLayout.constants";
import type { ResolvedTypeStyle } from "../../../../videoTheme/videoTheme.types";
import type { Input } from "../UncertaintyUnfold.schema";
import type { PlacedText } from "./TextBlock.types";

/** All texts but the values of the estimate and the reference. */
type PlacedCopy = {
  context: PlacedText;
  title: PlacedText;
  /** Unset, like the other end, where a value already shows its number. */
  axisMin: PlacedText | undefined;
  axisMax: PlacedText | undefined;
  unit: PlacedText;
  interval: PlacedText;
  interpretation: PlacedText;
};

/** Where everything stands once the picture is complete. */
export type UncertaintyLayout = PlacedCopy & {
  rulerY: number;
  lowerX: number;
  pointX: number;
  upperX: number;
  referenceX: number | undefined;
  /** Empty while values are hidden. */
  anchors: PlacedAnchorLabel[];
  reference: PlacedReference | undefined;
};

function _placeCopy({
  copy,
  plan,
}: Readonly<{ copy: MeasuredCopy; plan: VerticalPlan }>): PlacedCopy {
  const { paragraphTops, lineHeight } = plan;
  const { min, max, isBesideRuler } = copy.axisEnds;
  const [unitTop, intervalTop, interpretationTop] = paragraphTops;
  const column = { x: RULER.left, anchor: "start", lineHeight } as const;
  return {
    context: placeContext({ copy, lineHeight }),
    title: { ...copy.title, ...column, y: HEADER.titleY },
    axisMin: placeAxisEnd({ text: min, end: "left", isBesideRuler, plan }),
    axisMax: placeAxisEnd({ text: max, end: "right", isBesideRuler, plan }),
    unit: placeTextAtTop({
      text: copy.unit,
      x: (RULER.left + RULER.right) / 2,
      anchor: "middle",
      lineHeight,
      top: unitTop,
    }),
    interval: placeTextAtTop({
      ...column,
      text: copy.interval,
      top: intervalTop,
    }),
    interpretation: placeTextAtTop({
      ...column,
      text: copy.interpretation,
      top: interpretationTop,
    }),
  };
}

/**
 * Places every tick, mark and text of one input, for `UncertaintyUnfold` to
 * reveal. Every horizontal place comes from the one ruler, and every vertical
 * one from how much room the copy takes.
 */
export function getUncertaintyLayout({
  input,
  role,
}: Readonly<{ input: Input; role: ResolvedTypeStyle }>): UncertaintyLayout {
  const { axis, estimate, reference, showValues } = input;
  const getX = (value: number) => {
    const share = normalizeFiniteRange({ value, min: axis.min, max: axis.max });
    return RULER.left + (RULER.right - RULER.left) * share;
  };
  const referenceX = reference ? getX(reference.value) : undefined;
  const copy = measureCopy({ input, role, referenceX });
  const labels = showValues ? getAnchorLabels({ input, role, getX }) : [];
  const plan = getVerticalPlan({
    copy,
    labels,
    lineHeight: role.lineHeight ?? SAFE_LINE_HEIGHT,
  });
  return {
    ..._placeCopy({ copy, plan }),
    rulerY: plan.rulerY,
    lowerX: getX(estimate.lower),
    pointX: getX(estimate.point),
    upperX: getX(estimate.upper),
    referenceX,
    anchors: labels.map((label) => {
      return placeAnchorLabel({ label, plan });
    }),
    reference: placeReference({ copy, x: referenceX, plan }),
  };
}
