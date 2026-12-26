import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { getCacheSceneFromFrame } from "../getCacheSceneFromFrame";
import type { Input } from "../QueryColumnCacheGrowth.schema.ts";

/** Values needed to derive this visual's layout and appearance. */
type Options = {
  input: Input;
  scene: ReturnType<typeof getCacheSceneFromFrame>;
  frame: number;
  accent: string;
};

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  input: Options["input"];
  scene: Options["scene"];
  tableFrame: {
    x: number;
    y: number;
    width: number;
    height: number;
    rx: number;
    strokeWidth: number;
  };
  table: TextFitContainer;
  accent: Options["accent"];
  style: {
    readonly tableRadius: number;
    readonly tableStrokeWidth: number;
    readonly gridStrokeWidth: number;
    readonly missingDash: readonly number[];
    readonly missingStrokeWidth: number;
    readonly cardRadius: number;
    readonly cardStrokeWidth: number;
    readonly checkWidth: number;
    readonly routeStrokeWidth: number;
    readonly portRadius: number;
  };
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  columns: Array<{ id: string; label: string; cells: string[] }>;
};

/**
 * Returns the visible original or union columns and their theme values for
 * `CachedRelationFrame`, `CachedRelation`.
 */
export function useCachedRelationPresentation({
  input,
  scene,
  frame,
  accent,
}: Readonly<Options>): Presentation {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const hasExpandedColumns = frame >= 106;
  const columns = hasExpandedColumns ? scene.union : scene.original;
  const tableFrame = {
    x: 60,
    y: 260,
    width: scene.width,
    height: 74 + scene.rowCount * 44,
    rx: scales.corner(style.tableRadius),
    strokeWidth: scales.stroke(style.tableStrokeWidth),
  };
  // The text holds its position while the backdrop alone widens.
  const table = {
    left: tableFrame.x,
    top: tableFrame.y,
    width: hasExpandedColumns ? scene.union.length * 168 : tableFrame.width,
    height: tableFrame.height,
    radius: tableFrame.rx,
    stroke: tableFrame.strokeWidth / 2,
  };
  return {
    input,
    scene,
    accent,
    style,
    scales,
    color,
    columns,
    tableFrame,
    table,
  };
}
