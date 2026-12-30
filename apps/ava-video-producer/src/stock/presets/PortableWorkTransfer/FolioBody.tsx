import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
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
      <SteadyRect
        data-folio="one"
        x={folioX}
        width={folio.width}
        {...outline}
      />
      <SteadyShape
        shape={{
          kind: "path",
          d: `M${folioX + folio.width / 2 - 25} ${folio.top} v-${folio.handleHeight} h50 v${folio.handleHeight}`,
        }}
        profile={tokens.sketch.shape}
        fill="none"
        stroke={tokens.color.highlight}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
    </>
  );
}
