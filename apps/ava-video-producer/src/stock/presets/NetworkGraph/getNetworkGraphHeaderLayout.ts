import { getStockDisplayCopyFromDescriptor } from "../../copy/getStockDisplayCopyFromDescriptor/getStockDisplayCopyFromDescriptor";
import {
  getEyebrowTextPosition,
  getEyebrowTextSlot,
  getPillTextSlot,
} from "../../graphics-common/getSharedGraphicTextSlots";
import { GRAPHIC_WIDTH } from "../../graphics-common/graphicCanvas.constants";
import {
  COUNT_PILL_TOP,
  COUNT_PILL_WIDTH,
} from "../../graphics-networks/NetworkGraph/NetworkGraph.constants";
import { LEGACY_DISPLAY_COPY } from "../legacy/legacyDisplayCopy";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockTextSlotContext } from "../../contracts/stockTextLayout/StockTextLayoutContract.types";
import type { NetworkGraphInput } from "./NetworkGraph.schema";

/** Shared NetworkGraph header geometry used by preflight and SVG drawing. */
export type NetworkGraphHeaderLayout = Readonly<{
  pill: Readonly<{ x: number; y: number; width: number; text: string }>;
  headingSlot: SingleLineTextSlot;
  countSlot: SingleLineTextSlot;
}>;

function _getPill({
  input,
  theme,
}: StockTextSlotContext<NetworkGraphInput>): NetworkGraphHeaderLayout["pill"] {
  return {
    x: GRAPHIC_WIDTH - theme.semantic.layout.graphic.margin - COUNT_PILL_WIDTH,
    y: COUNT_PILL_TOP,
    width: COUNT_PILL_WIDTH,
    text: getStockDisplayCopyFromDescriptor({
      descriptor: LEGACY_DISPLAY_COPY["network-graph"].nodeCount,
      values: { count: String(input.nodes.length).padStart(2, "0") },
    }),
  };
}

/** Shares fixed-header copy, painted pill clearance and authored slots. */
export function getNetworkGraphHeaderLayout({
  input,
  theme,
}: StockTextSlotContext<NetworkGraphInput>): NetworkGraphHeaderLayout {
  const copy = LEGACY_DISPLAY_COPY["network-graph"];
  const pill = _getPill({ input, theme, canvas: { width: 960, height: 600 } });
  const origin = getEyebrowTextPosition({
    origin: theme.semantic.layout.graphic.eyebrowOrigin,
  });
  // StockRect's omitted strokeWidth is the SVG default of one authored pixel.
  const strokeInset = theme.components.Pill.strokeAlpha > 0 ? 0.5 : 0;
  const headingSlot: SingleLineTextSlot = {
    ...getEyebrowTextSlot({
      theme,
      text: getStockDisplayCopyFromDescriptor({
        descriptor: copy.relationshipNetwork,
      }),
      identity: {
        item: "network-graph",
        slotId: "header.relationshipNetwork",
        fieldPath: ["displayCopy", "relationshipNetwork"],
        tokenPath: "text.graphic.eyebrow",
      },
      availableBounds: {
        x: origin.x,
        y: 0,
        width: pill.x - strokeInset - origin.x,
        height: pill.y + theme.components.Pill.height + strokeInset,
      },
    }),
    unsupportedGeometry: theme.semantic.sketch.box.roughness
      ? "rough-pill"
      : undefined,
  };
  const countSlot = getPillTextSlot({
    theme,
    ...pill,
    identity: {
      item: "network-graph",
      slotId: "header.nodeCount",
      fieldPath: ["nodes"],
      tokenPath: "text.graphic.pill",
    },
  });
  return { pill, headingSlot, countSlot };
}
