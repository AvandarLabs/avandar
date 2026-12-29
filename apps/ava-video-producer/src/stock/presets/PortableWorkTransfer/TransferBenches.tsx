import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TRANSFER_LAYOUT } from "./PortableWorkTransfer.constants";
import type { ReactNode } from "react";

/** One tabletop with a leg near each end. */
function _getBenchPath([left, right]: readonly [number, number]): string {
  const { y } = TRANSFER_LAYOUT.bench;
  return `M${left} ${y} H${right} M${left + 9} ${y} v8 M${right - 9} ${y} v8`;
}

/** Tool A's bench under the originals and Tool B's under what arrives. */
export function TransferBenches(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { bench } = TRANSFER_LAYOUT;
  return (
    <>
      <SteadyShape
        shape={{ kind: "path", d: _getBenchPath(bench.source) }}
        profile={tokens.sketch.shape}
        data-source-bench="true"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.heavy)}
      />
      <SteadyShape
        shape={{ kind: "path", d: _getBenchPath(bench.destination) }}
        profile={tokens.sketch.shape}
        data-destination-bench="true"
        stroke={tokens.color.line}
        strokeWidth={scales.stroke(tokens.stroke.heavy)}
      />
    </>
  );
}
