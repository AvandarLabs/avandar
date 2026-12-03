import { Caption } from "../../graphics-common/Caption";
import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Guide } from "../../graphics-common/Guide";
import { getRadialNetworkTextSlots } from "../../presets/RadialNetwork/getRadialNetworkTextSlots";
import { getRadialNodes } from "../../presets/RadialNetwork/getRadialNodes";
import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RadialHub } from "./RadialHub/RadialHub";
import { CENTER, ORBIT } from "./RadialNetwork.constants";
import { RadialSpoke } from "./RadialSpoke";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { RadialNetworkInput } from "../../presets/RadialNetwork/RadialNetwork.schema";
import type { ReactNode } from "react";

type Props = GraphicProps & { input: RadialNetworkInput };

/** Draws the bounded authored radial-network study at an explicit frame. */
export function RadialNetwork({
  input,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const textSlots = useTextSlots(input);
  const nodes = getRadialNodes(input.spokes);
  return (
    <g>
      <Eyebrow fit={getFitFromSlot(textSlots[0])}>{textSlots[0].text}</Eyebrow>
      {input.showOrbit ? (
        <Guide
          cx={CENTER.x}
          cy={CENTER.y}
          rx={ORBIT.radiusX}
          ry={ORBIT.radiusY}
        />
      ) : null}
      {nodes.map((node, i) => {
        return (
          <RadialSpoke
            key={node.label}
            textSlot={textSlots[i + 1]}
            node={node}
            index={i}
            frame={frame}
            accent={accent}
          />
        );
      })}
      <RadialHub
        textSlots={textSlots}
        input={input}
        frame={frame}
        accent={accent}
      />
      <Caption fit={getFitFromSlot(textSlots[textSlots.length - 1])}>
        {textSlots[textSlots.length - 1].text}
      </Caption>
    </g>
  );
}

function useTextSlots(input: RadialNetworkInput) {
  const resolved = GraphicThemeHooks.useGraphicTheme();
  const semantic = GraphicThemeHooks.useGraphicTokens();
  const textSlots = getRadialNetworkTextSlots({
    input: input,
    theme: { ...resolved, semantic },
    canvas: { width: 960, height: 600 },
  });
  return textSlots;
}
