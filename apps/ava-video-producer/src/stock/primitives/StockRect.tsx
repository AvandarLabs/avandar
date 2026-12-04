import { getSketchPathsFromShape } from "../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import { getObstacleBoxesFromShape } from "../textFit/getObstacleBoxesFromShape/getObstacleBoxesFromShape";
import { useTextFitCollector } from "../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode, SVGProps as Props } from "react";

type ReportObstacleOptions = {
  props: Props<SVGRectElement>;
  collector: ReturnType<typeof useTextFitCollector>;
};

function _reportObstacle({
  props,
  collector,
}: Readonly<ReportObstacleOptions>): void {
  const {
    x = 0,
    y = 0,
    width,
    height,
    stroke,
    fill = "none",
    strokeWidth = 1,
  } = props;
  if (
    collector &&
    stroke &&
    stroke !== "none" &&
    typeof x === "number" &&
    typeof y === "number" &&
    typeof width === "number" &&
    typeof height === "number"
  ) {
    getObstacleBoxesFromShape({
      shape: { kind: "rect", x, y, width, height },
      halfStroke: Number(strokeWidth) / 2,
      isOpaquelyFilled:
        fill !== "none" &&
        (props.fillOpacity === undefined || Number(props.fillOpacity) >= 0.95),
    }).forEach((box) => {
      collector.reportObstacle(box);
    });
  }
}

/**
 * A box drawn with the theme's box sketch profile (`sketch.box`): the plain
 * SVG rect while the profile is smooth, seeded roughjs outlines otherwise.
 * Text is never sketched. Used by panels, pills, and preset boxes.
 */
export function StockRect(props: Props<SVGRectElement>): ReactNode {
  const profile = GraphicThemeHooks.useGraphicTokens().sketch.box;
  const collector = useTextFitCollector();
  const {
    x = 0,
    y = 0,
    width,
    height,
    stroke,
    fill = "none",
    strokeWidth = 1,
    rx: _rx,
    ry: _ry,
    children,
    ...attributes
  } = props;
  _reportObstacle({ props, collector });
  if (
    !profile.roughness ||
    !stroke ||
    stroke === "none" ||
    typeof x !== "number" ||
    typeof y !== "number" ||
    typeof width !== "number" ||
    typeof height !== "number"
  ) {
    return <rect {...props} />;
  }
  const paths = getSketchPathsFromShape({
    shape: { kind: "rect", x, y, width, height },
    profile,
    paint: { stroke, strokeWidth: Number(strokeWidth), fill },
  });
  return (
    <g {...attributes} data-rough-box={profile.roughness}>
      {paths.map((path, index) => {
        return <path key={index} {...path} />;
      })}
      {children}
    </g>
  );
}
