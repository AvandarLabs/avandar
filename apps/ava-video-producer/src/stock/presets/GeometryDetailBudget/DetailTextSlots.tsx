import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DetailTextSlotsContext } from "./DetailTextSlotsContext";
import { getDetailTextSlots } from "./getDetailTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/** Supplies intrinsic checked geometry without changing classic SVG nesting. */
export function DetailTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <DetailTextSlotsContext.Provider
      value={getDetailTextSlots({
        input,
        theme,
        canvas: { width: 960, height: 600 },
      })}
    >
      {children}
    </DetailTextSlotsContext.Provider>
  );
}
