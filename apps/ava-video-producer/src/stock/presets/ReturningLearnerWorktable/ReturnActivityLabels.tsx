import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ReturningCheckedLabel } from "./ReturningCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  index: number;
};
/** Draws the ReturnActivityLabels group with fixed authored geometry. */
export function ReturnActivityLabels({ index }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <>
      <g>
        <ReturningCheckedLabel
          slotId={`returnActivities.${index}.number`}
          color={tokens.color.highlight}
        />
        <ReturningCheckedLabel slotId={`returnActivities.${index}.label`} />
        <ReturningCheckedLabel slotId={`returnActivities.${index}.kindLabel`} />
      </g>
    </>
  );
}
