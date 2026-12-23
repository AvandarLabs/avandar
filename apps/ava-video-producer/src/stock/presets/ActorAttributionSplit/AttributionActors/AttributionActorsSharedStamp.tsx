import { Motion } from "../../../../motion";
import { ActorAccountStamp } from "../ActorAccountStamp";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type ParentProps = {
  frame: number;
  input: Input;
  accent: string;
};

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  separation: number;
  accountIndex: number;
  shared: Readonly<ParentProps>["input"]["accounts"][number];
};

/** Renders the attribution actors shared stamp in authored paint order. */
export function AttributionActorsSharedStamp(
  options: Readonly<Props>,
): ReactNode {
  const y = Motion.mix({ t: options.separation, from: 245, to: 490 });
  return (
    <g data-shared-stamp="true" transform={`translate(300 ${y})`}>
      <ActorAccountStamp
        canvasOffset={{ x: 300, y }}
        label={options.shared.label}
        accountIndex={options.accountIndex}
        slotId="accounts.shared.label"
        strokeColor={options.tokens.color.inactive}
      />
    </g>
  );
}
