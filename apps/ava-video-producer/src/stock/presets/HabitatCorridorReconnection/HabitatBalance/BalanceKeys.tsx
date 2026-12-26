import { LowLabel } from "../../../primitives/LabelInRoom/LowLabel";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useHolderLine } from "../../../primitives/useHolderLine";
import { useQuietInk } from "../../../primitives/useQuietInk";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BALANCE_COLUMNS } from "./balanceColumns.constants";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Input } from "../HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

type Props = { accent: string; copy: Input["copy"]; type: RoomyType };

const LABEL = { y: 442, bottom: 460 };
const SWATCH = { y: 446, size: 10, room: 16 };

/** The names of the two parts, each with the color it has in the bands. */
export function BalanceKeys({
  accent,
  copy,
  type,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const holder = useHolderLine();
  const quietInk = useQuietInk();
  const { habitat, other } = BALANCE_COLUMNS;
  return (
    [
      { field: "habitat", place: habitat, fill: accent, ink: undefined },
      { field: "otherLand", place: other, fill: color.line, ink: quietInk },
    ] as const
  ).map(({ field, place, fill, ink }) => {
    return (
      <g key={field}>
        <SteadyRect
          x={place.x}
          y={SWATCH.y}
          width={SWATCH.size}
          height={SWATCH.size}
          {...{ fill, strokeWidth }}
          stroke={holder}
        />
        <LowLabel
          {...{ ...LABEL, type }}
          x={place.x + SWATCH.room}
          width={place.width - SWATCH.room}
          text={copy[field]}
          fit={{ slotId: `copy.${field}`, fieldPath: ["copy", field] }}
          color={ink}
        />
      </g>
    );
  });
}
