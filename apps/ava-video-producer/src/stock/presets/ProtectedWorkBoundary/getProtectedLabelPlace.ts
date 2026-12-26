import { prop, propEq } from "@avandar/utils";
import { getBlockBox } from "./blockBoxHelpers";
import { CARD, GROUP, PLAN } from "./boundaryLayout.constants";
import { getProtectedGroups } from "./getProtectedGroups";
import { getRaisedLabel } from "./getRaisedLabel";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { FitTextSize } from "../../primitives/FitText/wrapTextToLines";
import type { Input } from "./ProtectedWorkBoundary.schema";

/** Where the label of the protected blocks is, and how far it reaches. */
export type ProtectedLabelPlace = {
  x: number;
  y: number;
  /** The column it is set in. */
  column: number;
  bottom: number;
  left: number;
  right: number;
  top: number;
};

/** The lowest that the card gets on its way over the plan. */
const LANE_BOTTOM = CARD.laneY + CARD.height;

type Options = {
  input: Input;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
};

/** A place, and whether the label breaks between words only there. */
type Candidate = { isWhole: boolean; place: ProtectedLabelPlace };

/**
 * The label over each group, the widest one first: from its left end on, and
 * up to its right end.
 */
function _listPlaces({
  input,
  narrowest,
  ...type
}: Readonly<Options & Readonly<{ narrowest: number }>>): Candidate[] {
  const bottom = PLAN.y - GROUP.label;
  const groups = [...getProtectedGroups(input)].sort((first, second) => {
    return second.right - second.left - (first.right - first.left);
  });
  return groups.flatMap(({ left, right }) => {
    const column = Math.max(right - left - 2 * GROUP.indent, narrowest);
    const { y, width, height, isWhole } = getRaisedLabel({
      ...type,
      text: input.labels.protected,
      width: column,
      maxLines: GROUP.maxLines,
      bottom,
    });
    return [left + GROUP.indent, right - GROUP.indent - width].map((x) => {
      const reach = { left: x, right: x + width, top: bottom - height };
      return { isWhole, place: { x, y, column, bottom, ...reach } };
    });
  });
}

/**
 * The label stands on the widest group of protected blocks. Where that is
 * narrower than the label, it reaches out to the side that keeps clear of the
 * block a request goes down into. Without such a side in the plan it takes
 * more lines over its own blocks, or reaches out of the plan where those have
 * no room for its words.
 */
export function getProtectedLabelPlace(
  options: Readonly<Options>,
): ProtectedLabelPlace {
  const { slots, request } = options.input;
  const index = slots.findIndex(propEq("id", request.agreedSlotId ?? ""));
  const agreed =
    index < 0 ? undefined : getBlockBox({ index, numBlocks: slots.length });
  const isClear = ({ left, right }: ProtectedLabelPlace): boolean => {
    return !agreed || right < agreed.x || left > agreed.x + agreed.width;
  };
  const roomy = _listPlaces({ ...options, narrowest: GROUP.narrowest })
    .map(prop("place"))
    .filter(({ left, right }) => {
      return left >= GROUP.reach.left && right <= GROUP.reach.right;
    });
  const clear = roomy.filter(isClear);
  const inPlan = clear.find(({ left, right }) => {
    return left >= PLAN.x && right <= PLAN.right;
  });
  const overBlocks = _listPlaces({ ...options, narrowest: 0 }).find(
    ({ isWhole, place }) => {
      return isWhole && isClear(place) && place.top > LANE_BOTTOM;
    },
  );
  return inPlan ?? overBlocks?.place ?? clear[0] ?? roomy[0];
}
