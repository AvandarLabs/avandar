import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { CacheScene } from "../getCacheSceneFromFrame";

/** Top edge of the table in canvas units. */
export const TABLE_TOP = 260;

/** The table's outline, its theme values and the enclosure of its text. */
type Presentation = {
  tableFrame: {
    x: number;
    y: number;
    width: number;
    height: number;
    rx: number;
    strokeWidth: number;
  };
  /** The enclosure text is checked against, which ignores the growth. */
  table: TextFitContainer;
  style: {
    readonly gridStrokeWidth: number;
    readonly checkWidth: number;
  };
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
};

/**
 * Returns the table's geometry and theme values for `CachedRelation`,
 * `CachedRelationFrame` and the columns that wait beside it.
 */
export function useCachedRelationPresentation({
  scene,
}: Readonly<{ scene: CacheScene }>): Presentation {
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const tableFrame = {
    x: 60,
    y: TABLE_TOP,
    width: scene.width,
    height: 74 + scene.rowCount * 44,
    rx: scales.corner(style.tableRadius),
    strokeWidth: scales.stroke(style.tableStrokeWidth),
  };
  const table = {
    left: tableFrame.x,
    top: tableFrame.y,
    width: scene.textWidth,
    height: tableFrame.height,
    radius: tableFrame.rx,
    stroke: tableFrame.strokeWidth / 2,
  };
  return { tableFrame, table, style, scales, color };
}
