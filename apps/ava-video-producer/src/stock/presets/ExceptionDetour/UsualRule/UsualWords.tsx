import { LabelInRoom } from "../../../primitives/LabelInRoom/LabelInRoom";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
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
  return (
    <>
      <g data-standard-outcome="true">
        <LabelInRoom
          text={rule.outcome}
          {...OUTCOME}
          y={isUnder ? 330 : 210}
          bottom={bottom}
          fit={{ slotId: "rule.outcome", fieldPath: ["rule", "outcome"] }}
        />
      </g>
      <LabelInRoom
        text={pathLabels.standard}
        {...PATH_NAME}
        y={isUnder ? 340 : 240}
        bottom={bottom}
        color={color.textMuted}
        fit={{
          slotId: "pathLabels.standard",
          fieldPath: ["pathLabels", "standard"],
        }}
      />
    </>
  );
}
