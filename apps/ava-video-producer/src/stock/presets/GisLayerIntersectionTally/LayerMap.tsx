import { useId } from "react";
import { getHomePlaces } from "./getHomePlaces";
import { getMapPointFromPosition } from "./getMapPointFromPosition";
import { HomeClearings } from "./HomeClearings";
import { LayerDefinitions } from "./LayerDefinitions";
import { ResultArea } from "./ResultArea";
import { SheetOutline } from "./SheetOutline";
import type { Input } from "./GisLayerIntersectionTally.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number; accent: string };

function _getPathFromPolygon(
  polygon: Input["layers"][number]["polygon"],
): string {
  const corners = polygon.map((position) => {
    const { x, y } = getMapPointFromPosition(position);
    return `${x} ${y}`;
  });
  return `M${corners.join(" L")} Z`;
}

/** Both outlines, and the hatch of the area that the rule picks. */
export function LayerMap({ input, frame, accent }: Readonly<Props>): ReactNode {
  const identity = useId().replaceAll(":", "");
  const { households, layers, operation, showLayerOutlines } = input;
  const { leaders } = getHomePlaces({ households, layers });
  const paths = layers.map(({ polygon }) => {
    return _getPathFromPolygon(polygon);
  });
  const [first, second] = paths;
  return (
    <g>
      <LayerDefinitions {...{ identity, first, second, accent }} />
      <ResultArea {...{ identity, first, second, accent, frame, operation }}>
        <HomeClearings leaders={leaders} />
      </ResultArea>
      {layers.map(({ id }, index) => {
        return (
          <SheetOutline
            key={id}
            {...{ id, index, frame }}
            path={paths[index]}
            isKept={showLayerOutlines}
          />
        );
      })}
    </g>
  );
}
