import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import { getCircleNodeLabelPositions } from "../../graphics-common/CircleNode/getCircleNodeLabelPositions";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import {
  getEyebrowTextSlot,
  getCaptionTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { CENTER } from "../../graphics-networks/RadialNetwork/RadialNetwork.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import { getRadialNodes } from "./getRadialNodes";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { RadialNetworkInput } from "./RadialNetwork.schema";

/** Every radial header, endpoint, hub and caption in SVG paint order. */
export function getRadialNetworkTextSlots({
  input,
  theme,
}: StockTextSlotContext<RadialNetworkInput>): readonly SingleLineTextSlot[] {
  const copy = LEGACY_DISPLAY_COPY["radial-network"];
  return [
    getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({ descriptor: copy.hubSpoke }),
      identity: _getIdentity(
        "header.hubSpoke",
        ["displayCopy", "hubSpoke"],
        "eyebrow",
      ),
    }),
    ...getRadialNodes(input.spokes).map((node, index) => {
      return _getSpokeSlot({ node, index, theme });
    }),
    ...(["label", "detail"] as const).map((field) => {
      return _getHubSlot({
        input,
        theme,
        field,
        canvas: { width: 960, height: 600 },
      });
    }),
    getCaptionTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.manyEndpointsOneSharedCenter,
      }),
      identity: _getIdentity(
        "caption.manyEndpointsOneSharedCenter",
        ["displayCopy", "manyEndpointsOneSharedCenter"],
        "caption",
      ),
    }),
  ];
}

function _getIdentity(
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  role: string,
) {
  return {
    item: "radial-network",
    slotId,
    fieldPath,
    tokenPath: `text.graphic.${role}`,
  };
}

function _getSpokeSlot({
  node,
  index,
  theme,
}: Readonly<{
  node: { label: string; x: number; y: number };
  index: number;
  theme: ResolvedVideoTheme;
}>): SingleLineTextSlot {
  const position = getCircleNodeLabelPositions({
    ...node,
    node: theme.components.Node,
    nodeRadius: theme.components.Node.radiusXs,
  });
  return {
    ..._getIdentity(`spokes.${index}`, ["spokes", index], "label"),
    text: node.label,
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic.label,
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x: position.x,
    y: position.labelY,
    anchor: "middle",
    width: 140,
    classicReference: { fontId: "arial", fontSize: 18 },
  };
}
function _getHubSlot({
  input,
  theme,
  field,
}: StockTextSlotContext<RadialNetworkInput> & {
  field: "label" | "detail";
}): SingleLineTextSlot {
  const role = field === "label" ? "title" : "detail";
  return {
    ..._getIdentity(`hub.${field}`, ["hub", field], role),
    text: input.hub[field],
    ...getEffectiveStockTextStyle({
      role: theme.semantic.text.graphic[role],
      codeRole: theme.semantic.text.graphic.code,
      fontSizes: theme.mantine.fontSizes,
    }),
    policy: "single-line",
    x: CENTER.x,
    y:
      CENTER.y +
      theme.components.RadialNetwork[
        field === "label" ? "hubLabelOffset" : "hubDetailOffset"
      ],
    anchor: "middle",
    width: 116,
    classicReference: {
      fontId: "arial",
      fontSize: field === "label" ? 25 : 12,
    },
  };
}
