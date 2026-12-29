import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getTransferSceneFromFrame } from "./getTransferSceneFromFrame";
import { TransferBenches } from "./TransferBenches";
import { TransferCaptions } from "./TransferCaptions";
import { TransferFolio } from "./TransferFolio";
import { TransferOriginals } from "./TransferOriginals";
import { TransferOwner } from "./TransferOwner";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

/** Inputs for PortableWorkTransfer. */
type Props = GraphicProps & { input: Input };

/**
 * A person packs copies of their work into a folio, carries it closed to
 * another tool and unpacks it there. The originals never move.
 */
export function PortableWorkTransfer({
  frame,
  id,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scene = getTransferSceneFromFrame({ motion, frame, input });
  return (
    <g>
      <TransferCaptions input={input} frame={frame} scene={scene} />
      <TransferBenches />
      <TransferOriginals input={input} scene={scene} accent={accent} />
      <TransferFolio id={id} input={input} scene={scene} accent={accent} />
      <TransferOwner scene={scene} />
    </g>
  );
}
