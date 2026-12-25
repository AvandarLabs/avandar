import { RoomyLabel } from "../../../primitives/RoomyLabel/RoomyLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReturningLearnerWorktable.schema";
import type { ReturnType } from "../useReturnType";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  index: number;
  type: ReturnType;
  work: Input["priorWork"][number];
};

const ROW = { y: 80, maxLines: 5, bottom: 126 };
const KEYS = { x: 236, step: 232, numberX: 16, nameX: 30, nameWidth: 190 };
const SWATCH = { y: 69, width: 10, height: 13 };

/** The key of one sheet: its color, its number and its name. */
export function SheetKey({
  accent,
  index,
  type,
  work,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const x = KEYS.x + index * KEYS.step;
  return (
    <>
      <SteadyRect
        {...{ ...SWATCH, x }}
        fill={color.surface}
        stroke={accent}
        strokeWidth={useCappedStroke("hairline")}
      />
      <RoomyLabel
        {...ROW}
        x={x + KEYS.numberX}
        width={KEYS.nameX - KEYS.numberX}
        maxLines={1}
        text={String(index + 1)}
        type={type.number}
        fit={{
          slotId: `priorWork.${index}.key`,
          fieldPath: ["priorWork", index],
        }}
      />
      <RoomyLabel
        {...ROW}
        x={x + KEYS.nameX}
        width={KEYS.nameWidth}
        text={work.label}
        type={type.label}
        fit={{
          slotId: `priorWork.${index}.label`,
          fieldPath: ["priorWork", index, "label"],
        }}
      />
    </>
  );
}
