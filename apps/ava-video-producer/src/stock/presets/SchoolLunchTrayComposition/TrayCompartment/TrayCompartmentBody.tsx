import { StockRect } from "../../../primitives/StockRect";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { useTrayCompartmentPresentation } from "./useTrayCompartmentPresentation";
import type { ReactNode } from "react";

type Props = {
  box: TextFitContainer;
  tokens: ReturnType<typeof useTrayCompartmentPresentation>["tokens"];
};
/** Render the tray compartment body. */
export function TrayCompartmentBody({
  box,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <StockRect
      x={box.left}
      y={box.top}
      width={box.width}
      height={box.height}
      rx={box.radius}
      fill={tokens.color.surface}
      stroke={tokens.color.line}
      strokeWidth={box.stroke * 2}
    />
  );
}
