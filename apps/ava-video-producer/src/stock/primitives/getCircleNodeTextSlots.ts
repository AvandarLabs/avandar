import { getCircleNodeLabelPositions } from "../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { getEffectiveStockTextStyle } from "../graphics-common/getEffectiveStockTextStyle";
import type { ResolvedVideoTheme } from "../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";

type CircleNodeDatum = Readonly<{
  x: number;
  y: number;
  label: string;
  detail?: string;
}>;

type CircleNodeTextSlotsOptions = Readonly<{
  item: string;
  node: CircleNodeDatum;
  index: number;
  nodeRadius: number;
  theme: ResolvedVideoTheme;
}>;

type CircleNodeRoleSlotOptions = Readonly<{
  item: string;
  index: number;
  roleName: "label" | "detail";
  text: string;
  position: Readonly<{ x: number; labelY: number; detailY: number }>;
  theme: ResolvedVideoTheme;
}>;

function _buildCircleNodeRoleSlot({
  item,
  index,
  roleName,
  text,
  position,
  theme,
}: CircleNodeRoleSlotOptions): SingleLineTextSlot {
  return {
    item,
    slotId: `nodes.${index}.${roleName}`,
    fieldPath: ["nodes", index, roleName],
    tokenPath: `text.graphic.${roleName}`,
    text,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[roleName],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x: position.x,
    y: roleName === "label" ? position.labelY : position.detailY,
    anchor: "middle",
    width: roleName === "label" ? 150 : 170,
    classicReference: {
      fontId: "arial",
      fontSize: roleName === "label" ? 18 : 12,
    },
  };
}

/**
 * Builds the single-line label and optional detail text slots anchored below a
 * circle node using the theme's node label offsets and classic width budgets.
 *
 * Use in node-based stock presets, for example network graphs and traversal
 * diagrams, so preflight measurement matches circle-node rendering.
 */
export function getCircleNodeTextSlots({
  item,
  node,
  index,
  nodeRadius,
  theme,
}: CircleNodeTextSlotsOptions): SingleLineTextSlot[] {
  const position = getCircleNodeLabelPositions({
    ...node,
    node: theme.components.Node,
    nodeRadius,
  });
  return (["label", "detail"] as const).flatMap((roleName) => {
    const text = node[roleName];
    if (text === undefined) {
      return [];
    }
    return [
      _buildCircleNodeRoleSlot({
        item,
        index,
        roleName,
        text,
        position,
        theme,
      }),
    ];
  });
}
