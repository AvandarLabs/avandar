import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useThemedRoom } from "../useThemedRoom";
import type { Input } from "../ExceptionDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input };

/** Where the words over and under the usual route have to end. */
const OVER_ROUTE = 290;
const UNDER_ROUTE = 480;
const OUTCOME = {
  x: 790,
  width: 200,
  fontSize: 18,
  maxLines: 4,
  anchor: "middle",
} as const;
const PATH_NAME = {
  x: 550,
  width: 210,
  fontSize: 16,
  maxLines: 3,
  anchor: "middle",
} as const;

/** The usual outcome and its path's name, opposite the exception. */
export function UsualWords({
  input: { detourSide, pathLabels, rule },
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const isUnder = detourSide === "above";
  const bottom = isUnder ? UNDER_ROUTE : OVER_ROUTE;
  const outcome = useThemedRoom({
    ...OUTCOME,
    text: rule.outcome,
    y: isUnder ? 330 : 210,
    bottom,
    fit: { slotId: "rule.outcome", fieldPath: ["rule", "outcome"] },
  });
  const pathName = useThemedRoom({
    ...PATH_NAME,
    text: pathLabels.standard,
    y: isUnder ? 340 : 240,
    bottom,
    fit: {
      slotId: "pathLabels.standard",
      fieldPath: ["pathLabels", "standard"],
    },
  });
  return (
    <>
      <g data-standard-outcome="true">
        <LabelInRoom {...outcome} />
      </g>
      <LabelInRoom {...pathName} color={color.textMuted} />
    </>
  );
}
