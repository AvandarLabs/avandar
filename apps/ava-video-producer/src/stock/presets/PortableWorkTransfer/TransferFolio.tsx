import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { FolioBody } from "./FolioBody";
import { FolioCopies } from "./FolioCopies";
import { FolioCover, type FolioOutline } from "./FolioCover";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { TransferScene } from "./getTransferSceneFromFrame";
import type { Input } from "./PortableWorkTransfer.schema";
import type { ReactNode } from "react";

type Props = {
  id: string;
  input: Input;
  scene: TransferScene;
  accent: string;
};

/**
 * The one folio that carries the copies. It travels closed with its load
 * fixed inside, and opens in Tool B only if the work is accepted.
 */
export function TransferFolio({
  id,
  input,
  scene,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { folio, row } = TRANSFER_LAYOUT;
  const { folioX } = scene;
  const outline = {
    y: folio.top,
    height: input.artifacts.length * row.pitch + 10,
    rx: scales.corner(tokens.corner.cell),
    fill: tokens.color.elevated,
    stroke: tokens.color.highlight,
    strokeWidth: scales.stroke(tokens.stroke.default),
  };
  return (
    <g>
      <FolioBody folioX={folioX} outline={outline} />
      <FolioCopies
        id={id}
        input={input}
        scene={scene}
        bodyHeight={outline.height}
        accent={accent}
      />
      <FolioCover
        id={id}
        input={input}
        folioX={folioX}
        coverage={scene.coverage}
        outline={outline}
      />
    </g>
  );
}
