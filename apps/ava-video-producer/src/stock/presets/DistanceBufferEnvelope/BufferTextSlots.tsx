import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BufferTextSlotsContext } from "./BufferTextSlotsContext";
import { getBufferTextSlots } from "./getBufferTextSlots/getBufferTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./DistanceBufferEnvelope.schema";
import type { ReactNode } from "react";

type Props = { input: Input; children: ReactNode };

/** Supplies intrinsic checked geometry without changing classic SVG nesting. */
export function BufferTextSlots({
  input,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <BufferTextSlotsContext.Provider
      value={getBufferTextSlots({
        input,
        theme,
        canvas: { width: 960, height: 600 },
      })}
    >
      {children}
    </BufferTextSlotsContext.Provider>
  );
}
