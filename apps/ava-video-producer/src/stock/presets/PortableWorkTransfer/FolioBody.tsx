import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { FolioOutline } from "./FolioCover";
import type { ReactNode } from "react";

type Props = { folioX: number; outline: FolioOutline };

/** The folio's back panel and the handle it is carried by. */
export function FolioBody({ folioX, outline }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { folio } = TRANSFER_LAYOUT;
  return (
    <>
      <StockRect data-folio="one" x={folioX} width={folio.width} {...outline} />
      <SketchedShape
        shape={{
          kind: "path",
          d: `M${folioX + folio.width / 2 - 25} ${folio.top} v-14 h50 v14`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </>
  );
}
