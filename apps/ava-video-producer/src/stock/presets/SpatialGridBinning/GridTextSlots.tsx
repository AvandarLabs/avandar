import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getGridTextSlots } from "./getGridTextSlots";
import { GridTextSlotsContext } from "./GridTextSlotsContext";
import { makeGridSceneFromInputAndFrame } from "./makeGridSceneFromInputAndFrame";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./SpatialGridBinning.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; children: ReactNode };

/** Retains full-state geometry while selecting current cell counts. */
export function GridTextSlots({
  input,
  frame,
  children,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme(),
    motion = GraphicThemeHooks.useGraphicMotion();
  const { cells } = makeGridSceneFromInputAndFrame({ input, frame, motion });
  const slots = getGridTextSlots({
    input,
    theme,
    canvas: { width: 960, height: 600 },
  }).map((slot) => {
    const cell = cells.find((candidate) => {
      return slot.slotId === `cells.${candidate.index}.count`;
    });
    return cell ? { ...slot, text: String(cell.arrived) } : slot;
  });
  return (
    <GridTextSlotsContext.Provider value={slots}>
      {children}
    </GridTextSlotsContext.Provider>
  );
}
