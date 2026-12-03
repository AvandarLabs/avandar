import { RehearsalCheckedLabel } from "../RehearsalCheckedLabel";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  outputIndex: number;
  showRules: boolean;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};
/** Displays the affine rule when rule copy is enabled. */
export function RehearsalRuleLabel({
  outputIndex,
  showRules,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {showRules ? (
        <RehearsalCheckedLabel
          slotId={`outputs.${outputIndex}.rule`}
          color={tokens.color.textMuted}
        />
      ) : undefined}
    </>
  );
}
