import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SERVICE_PART } from "./getServiceLayoutFromInput";
import { ServiceModuleHandle } from "./ServiceModuleHandle";
import { ServiceModuleLabel } from "./ServiceModuleLabel";
import type { RoomyType } from "../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ServicePoint } from "./serviceWorkerPose";
import type { ReactNode } from "react";

type Props = {
  part: { id: string; label: string };
  /** Which of the parts it is. */
  kind: "old" | "new" | "neighbor";
  fieldPath: ReadonlyArray<string | number>;
  place: ServicePoint;
  type: RoomyType;
  /** Whether the old part stands in its place at the side. */
  isRemoved?: boolean;
  accent: string;
};

/** A part with its name and its handle, wherever it is. */
export function ServiceModule({
  part: { id, label },
  kind,
  fieldPath,
  place: { x, y },
  type,
  isRemoved = false,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const stroke = useCappedStroke("default");
  const isNew = kind === "new";
  const { width, height } = SERVICE_PART;
  const radius = scales.corner(6);
  return (
    <g data-service-part={kind}>
      {/* Whatever a part passes never shows through a theme's clear cards. */}
      <rect {...{ x, y, width, height }} rx={radius} fill={color.ground} />
      <SteadyRect
        data-module={isNew ? undefined : id}
        data-replacement={isNew ? id : undefined}
        data-removed-original={isRemoved ? id : undefined}
        {...{ x, y, width, height }}
        rx={radius}
        fill={color.surface}
        stroke={isNew ? accent : color.line}
        strokeWidth={stroke}
      />
      <ServiceModuleLabel
        {...{ fieldPath, type }}
        text={label}
        place={{ x, y }}
        outline={{ radius, stroke: stroke / 2 }}
      />
      <ServiceModuleHandle place={{ x, y }} isQuiet={isRemoved} />
    </g>
  );
}
