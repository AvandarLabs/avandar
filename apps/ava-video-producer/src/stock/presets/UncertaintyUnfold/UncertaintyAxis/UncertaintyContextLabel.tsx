import { UncertaintyCheckedLabel } from "../UncertaintyCheckedLabel";
import type { useUncertaintyAxisPresentation } from "./useUncertaintyAxisPresentation";
import type { ReactNode } from "react";

type Props = Pick<ReturnType<typeof useUncertaintyAxisPresentation>, "tokens">;
/** Render the uncertainty context label. */
export function UncertaintyContextLabel({
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <UncertaintyCheckedLabel
      slotId="contextLabel"
      color={tokens.color.textMuted}
    />
  );
}
