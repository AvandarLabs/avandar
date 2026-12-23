import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

/** The widest each line may get before it runs into what stands next to it. */
const WIDEST = {
  /** Around a source card, 17 units from the chip inside it. */
  card: 16,
  /** Around a source chip, with its kind inside. */
  chip: 16,
  /** From a source to the hub, narrower than the dot traveling on it. */
  route: 5,
  /** Around an arrived port, 21 units from the next one. */
  port: 5,
  /** Around the hub, with the glyph inside. */
  rim: 14,
  /** The arrow inside the hub. */
  glyph: 9,
  /** Around the hub while it confirms, over the hub's label. */
  confirm: 5,
  /** From the hub to the destination, narrower than its dot. */
  output: 5,
  /** Inside a destination slot, which is 26 units high. */
  slot: 12,
} as const;

/** The drawn width of every line whose room is limited. */
export type MergeLines = Readonly<Record<keyof typeof WIDEST, number>>;

/**
 * How wide each line of `SourceMerge` is drawn: as the theme says, as long as
 * that leaves everything next to it clear. Its parts draw with these widths,
 * and `useMergeLayout` measures the painted edges from them.
 */
export function useMergeLines(): MergeLines {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const merge = GraphicThemeHooks.useGraphicProps({
    name: "SourceMerge",
    props: {},
  });
  const edge = GraphicThemeHooks.useGraphicProps({ name: "Edge", props: {} });
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const themed: MergeLines = {
    card: panel.strokeWidth,
    chip: merge.chipStrokeWidth,
    route: edge.strokeWidth,
    port: stroke.hairline,
    rim: merge.mergeStrokeWidth,
    glyph: merge.glyphWidth,
    confirm: merge.mergeStrokeWidth,
    output: merge.outEdgeWidth,
    slot: merge.slotStrokeWidth,
  };
  const getWidth = (line: keyof MergeLines): number => {
    return Math.min(scales.stroke(themed[line]), WIDEST[line]);
  };
  return {
    card: getWidth("card"),
    chip: getWidth("chip"),
    route: getWidth("route"),
    port: getWidth("port"),
    rim: getWidth("rim"),
    glyph: getWidth("glyph"),
    confirm: getWidth("confirm"),
    output: getWidth("output"),
    slot: getWidth("slot"),
  };
}
