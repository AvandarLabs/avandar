import { match } from "ts-pattern";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { SketchShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import type { ReactNode } from "react";

type Props = {
  permissionId: string;
  /** The place of the permission, which decides its shape. */
  index: number;
  x: number;
  y: number;
  color: string;
};

/** From the middle of a key to its edge. */
const REACH = 5;

/**
 * The mark that a permission and every contact that hangs on it share, at both
 * ends of their link. It tells them apart from the others when neither has a
 * name.
 */
export function PermissionKey({
  permissionId,
  index,
  x,
  y,
  color,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const name = (["circle", "square", "triangle"] as const)[index % 3];
  const shape = match(name)
    .returnType<SketchShape>()
    .with("circle", () => {
      return { kind: "circle", cx: x, cy: y, r: REACH };
    })
    .with("square", () => {
      return {
        kind: "rect",
        x: x - REACH,
        y: y - REACH,
        width: 2 * REACH,
        height: 2 * REACH,
      };
    })
    .with("triangle", () => {
      return {
        kind: "path",
        d: `M${x} ${y - REACH} L${x + REACH} ${y + REACH} H${x - REACH} Z`,
      };
    })
    .exhaustive();
  return (
    <g data-key={permissionId} data-shape={name}>
      <SteadyShape
        shape={shape}
        profile={tokens.sketch.shape}
        fill={tokens.color.ground}
        stroke={color}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
