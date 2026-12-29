import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getBorderPathFromCells } from "./getBorderPathFromCells";
import { getGroupingFromCells } from "./getGroupingFromCells";
import { useBorderPoses } from "./useBorderPoses";
import { useZoneColors } from "./useZoneColors";
import type { Input } from "./BoundaryRegroupingEffect.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

/** The zone borders over the squares: the first ones, or the next ones. */
export function GroupingBorders({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const colors = useZoneColors(accent);
  const poses = useBorderPoses(frame);
  return (
    <g>
      {poses.map(({ grouping, progress, opacity, strokeWidth }) => {
        return (
          <g key={grouping} data-seam-partition={grouping} opacity={opacity}>
            {getGroupingFromCells({ input, index: grouping }).map((zone) => {
              return (
                <g key={zone.id} data-zone-outline={zone.id}>
                  <SteadyShape
                    shape={{
                      kind: "path",
                      d: getBorderPathFromCells({
                        cells: zone.cells,
                        progress,
                      }),
                    }}
                    profile={sketch.shape}
                    stroke={colors[zone.zoneIndex]}
                    strokeWidth={strokeWidth}
                  />
                </g>
              );
            })}
          </g>
        );
      })}
    </g>
  );
}
