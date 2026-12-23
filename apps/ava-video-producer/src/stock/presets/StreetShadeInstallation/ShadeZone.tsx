import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SceneLabel } from "./SceneLabel";
import { ZoneFootprints } from "./ZoneFootprints";
import type { Input } from "./StreetShadeInstallation.schema";
import type { ReactNode } from "react";

type Props = { input: Input; index: number; frame: number; accent: string };
/** Zone-owned footprints preserve the complete supplied ground area. */
export function ShadeZone({
  input,
  index,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const zone = input.zones[index];
  const y = 165 + index * 65;
  return (
    <g data-zone={index} data-zone-id={zone.id}>
      <SceneLabel
        text={zone.label}
        fit={{
          slotId: `zones.${index}.label`,
          fieldPath: ["zones", index, "label"],
        }}
        x={45}
        y={y + 13}
        width={195}
      />
      <StockRect
        data-ground={index}
        x={285}
        y={y}
        width={600}
        height={36}
        fill={tokens.color.surface}
        stroke={accent}
      />
      <rect
        data-existing={index}
        x={285}
        y={y}
        width={(zone.existingShadeM2 / zone.areaM2) * 600}
        height={36}
        fill={tokens.color.accentAlt}
        fillOpacity={scales.wash(atomic.opacity["30"])}
      />
      <ZoneFootprints {...{ input, frame, zoneId: zone.id }} />
    </g>
  );
}
