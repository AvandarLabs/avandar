import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPortableWorkTransferTextSlots } from "./getPortableWorkTransferTextSlots/getPortableWorkTransferTextSlots";
import { getTransferSceneFromFrame } from "./getTransferSceneFromFrame";
import { TransferArtifact } from "./TransferArtifact/TransferArtifact";
import { TransferBenches } from "./TransferBenches";
import { TransferCaptions } from "./TransferCaptions";
import { TransferFolio } from "./TransferFolio";
import { TransferOwner } from "./TransferOwner";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";
/** Inputs for PortableWorkTransfer. */
type Props = GraphicProps & { input: Input };
/**
 * The owner carries copies across tools while source originals remain anchored.
 */
export function PortableWorkTransfer({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = getPortableWorkTransferTextSlots({ input, theme });
  const scene = getTransferSceneFromFrame({ motion, frame, input });
  return (
    <StockTextSlotsContext.Provider value={slots}>
      <g>
        <TransferCaptions input={input} frame={frame} folioX={scene.folioX} />
        <TransferBenches />
        {input.artifacts.map((artifact, index) => {
          return (
            <TransferArtifact
              key={artifact.id}
              artifact={artifact}
              index={index}
              x={50}
              y={210 + index * 86}
              isCopy={false}
              showIdentityTabs={input.showIdentityTabs}
              accent={accent}
            />
          );
        })}
        <TransferFolio
          input={input}
          scene={scene}
          frame={frame}
          accent={accent}
        />
        <TransferOwner scene={scene} />
      </g>
    </StockTextSlotsContext.Provider>
  );
}
