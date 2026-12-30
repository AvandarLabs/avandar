import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import { TransferArtifact } from "./TransferArtifact/TransferArtifact";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = { input: Input; scene: TransferScene; accent: string };

/**
 * The work that stays in Tool A. An original lights up while the hand draws
 * its copy across, which ties each copy to the card it came from.
 */
export function TransferOriginals({
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { card, originalX } = TRANSFER_LAYOUT;
  return (
    <g>
      {scene.copies.map(({ artifact, y, packing }, index) => {
        const isCopying = scene.hand.contactId === artifact.id && packing < 1;
        return (
          <g key={artifact.id}>
            <TransferArtifact
              artifact={artifact}
              index={index}
              x={originalX}
              y={y}
              isCopy={false}
              showIdentityTabs={input.showIdentityTabs}
              accent={accent}
            />
            <SteadyRect
              data-original-lit={isCopying ? artifact.id : undefined}
              x={originalX}
              y={y}
              width={card.width}
              height={card.height}
              rx={scales.corner(tokens.corner.chip)}
              fill="none"
              stroke={tokens.color.highlight}
              strokeWidth={scales.stroke(tokens.stroke.default)}
              opacity={isCopying ? 1 - packing : 0}
            />
          </g>
        );
      })}
    </g>
  );
}
