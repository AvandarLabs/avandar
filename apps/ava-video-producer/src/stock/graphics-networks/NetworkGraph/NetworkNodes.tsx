import { getNetworkGraphTextSlots } from "../../presets/NetworkGraph/getNetworkGraphTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { NetworkNode } from "./NetworkNode";
import type {
  NetworkNodeData,
  Props as NetworkGraphProps,
} from "./NetworkGraph.types";
import type { ReactNode } from "react";

type Props = Pick<NetworkNodeData, "frame" | "accent" | "style"> &
  Pick<NetworkGraphProps, "input">;

/** Renders NetworkGraph's nodes with their stable migrated text slots. */
export function NetworkNodes({
  input,
  frame,
  accent,
  style,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const slots = Object.fromEntries(
    getNetworkGraphTextSlots({
      input,
      theme,
      canvas: { width: 960, height: 600 },
    }).map((slot) => {
      return [slot.slotId, slot];
    }),
  );
  return (
    <>
      {input.nodes.map((node, i) => {
        return (
          <NetworkNode
            key={node.label}
            {...{ frame, accent, style, node, i }}
            textSlots={{
              label: slots[`nodes.${i}.label`],
              detail: slots[`nodes.${i}.detail`],
            }}
          />
        );
      })}
    </>
  );
}
