import { propEq } from "@avandar/utils";
import { GROUP, PLAN } from "./boundaryLayout.constants";
import { getBlockBox } from "./getBlockBox";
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

/** Between the end of a group and its label. */
const INDENT = 2;

/**
 * The label stands on the widest group of protected blocks. Where that is
 * narrower than the label, it reaches out to the side that keeps clear of the
 * block a request goes down into.
 */
export function getProtectedLabelPlace({
  input,
  ...type
}: Readonly<{
  input: Input;
  role: ResolvedTypeStyle;
  fontSize: FitTextSize;
}>): ProtectedLabelPlace {
  const { slots, request, labels } = input;
  const index = slots.findIndex(propEq("id", request.agreedSlotId ?? ""));
  const agreed =
    index < 0 ? undefined : getBlockBox({ index, numBlocks: slots.length });
  const bottom = PLAN.y - GROUP.label;
  const groups = [...getProtectedGroups(input)].sort((first, second) => {
    return second.right - second.left - (first.right - first.left);
  });
  const places = groups.flatMap(({ left, right }) => {
    const column = Math.max(right - left - 2 * INDENT, GROUP.narrowest);
    const { y, width, height } = getRaisedLabel({
      ...type,
      text: labels.protected,
      width: column,
      maxLines: GROUP.maxLines,
      bottom,
    });
    return [left + INDENT, right - INDENT - width].map((x) => {
      const reach = { left: x, right: x + width, top: bottom - height };
      return { x, y, column, bottom, ...reach };
    });
  });
  const onStage = places.filter((place) => {
    return place.left >= PLAN.x && place.right <= PLAN.right;
  });
  const isClear = ({ left, right }: ProtectedLabelPlace): boolean => {
    return !agreed || right < agreed.x || left > agreed.x + agreed.width;
  };
  return onStage.find(isClear) ?? onStage[0];
}
