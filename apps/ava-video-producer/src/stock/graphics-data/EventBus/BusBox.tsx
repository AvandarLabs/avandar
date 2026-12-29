import { SketchedShape } from "../../primitives/SketchedShape";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getDrawnOutlineFromBox } from "./getDrawnOutlineFromBox";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof SteadyRect>, "strokeWidth"> & {
  strokeWidth: number;
};

/**
 * The bus or one of its cards. Smooth themes draw a `SteadyRect`. A hand-drawn
 * one looks the same, but its line is made of straight pieces, which are
 * painted exactly where `getDrawnEdgeFromBox` tells an event to meet them.
 */
export function BusBox(props: Readonly<Props>): ReactNode {
  const { box: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  const { x, y, width, height, fill, stroke, strokeWidth, ...rest } = props;
  if (profile.roughness === 0 || !stroke || stroke === "none") {
    return <SteadyRect {...props} />;
  }
  const { rx: _rx, ...attributes } = rest;
  const box = { x, y, width, height };
  const pathData = getDrawnOutlineFromBox({ box, profile, strokeWidth })
    .map((points) => {
      const places = points.map((point) => {
        return `${point.x} ${point.y}`;
      });
      return `M${places.join(" L")}`;
    })
    .join(" ");
  // The outline already wanders, and is not to be sketched a second time.
  const smooth = { ...profile, roughness: 0 };
  return (
    <g {...attributes} data-rough-box={profile.roughness}>
      <SketchedShape
        shape={{ kind: "rect", ...box }}
        profile={smooth}
        fill={fill}
      />
      <SketchedShape
        shape={{ kind: "path", d: pathData }}
        profile={smooth}
        fill="none"
        stroke={stroke}
        strokeWidth={strokeWidth}
      />
    </g>
  );
}
