import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DistrictFootprint } from "./DistrictFootprint";
import { MAP } from "./getMapPointFromPosition";
import { useDistrictColors } from "./useDistrictColors";
import type { Input } from "./LocationUncertaintyBoundary.schema";
import type { ReactNode } from "react";

type Props = { districts: Input["districts"]; accent: string };

/** The map without any records. */
export function MapDistricts({
  districts,
  accent,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const colors = useDistrictColors(accent);
  return (
    <g>
      <StockRect
        x={MAP.x}
        y={MAP.y}
        width={MAP.size}
        height={MAP.size}
        fill={color.surface}
        stroke={color.line}
      />
      {districts.map((district, index) => {
        return (
          <DistrictFootprint
            key={district.id}
            {...{ district, index }}
            color={colors[index]}
          />
        );
      })}
    </g>
  );
}
