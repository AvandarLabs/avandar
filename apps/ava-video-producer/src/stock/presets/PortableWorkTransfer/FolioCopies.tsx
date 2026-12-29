import { FolioOpening } from "./FolioOpening";
import { TransferArtifact } from "./TransferArtifact/TransferArtifact";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  input: Input;
  scene: TransferScene;
  bodyHeight: number;
  accent: string;
};

/**
 * The load. A copy shows only through the folio's opening until the hand
 * draws it out of the open side in Tool B, where it stands in full view.
 */
export function FolioCopies({
  id,
  input,
  scene,
  bodyHeight,
  accent,
}: Readonly<Props>): ReactNode {
  return scene.copies.map(({ artifact, x, y, unloading }, index) => {
    const clipId = `${id}-folio-${index}`;
    const isDocked = unloading === 1;
    return (
      <g key={artifact.id}>
        <FolioOpening
          clipId={clipId}
          folioX={scene.folioX}
          bodyHeight={bodyHeight}
          unloading={unloading}
        />
        <g
          clipPath={isDocked ? undefined : `url(#${clipId})`}
          opacity={scene.coverage === 1 ? 0 : 1}
          data-destination-use={isDocked ? true : undefined}
        >
          <TransferArtifact
            artifact={artifact}
            index={index}
            x={x}
            y={y}
            isCopy
            showIdentityTabs={input.showIdentityTabs}
            accent={accent}
          />
        </g>
      </g>
    );
  });
}
