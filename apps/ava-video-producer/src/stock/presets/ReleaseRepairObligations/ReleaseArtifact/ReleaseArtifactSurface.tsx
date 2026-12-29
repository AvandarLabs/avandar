import { useCopyFill } from "../../../primitives/RoomyLabel/useCopyFill";
import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useMarkStroke } from "../IssueMark/useMarkStroke";
import { PAGE } from "../releaseLayout.constants";
import type { Input } from "../ReleaseRepairObligations.schema";
import type { ReactNode } from "react";

type Props = Pick<Input["artifact"], "kind"> & { x: number; accent: string };

/**
 * The paper of a guide, or the rounder panel of a prototype. Nothing it is
 * carried over shows through it.
 */
export function ReleaseArtifactSurface({
  kind,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <SteadyRect
      data-release-artifact={kind}
      x={x}
      y={PAGE.y}
      width={PAGE.width}
      height={PAGE.height}
      rx={scales.corner(kind === "guide" ? 3 : corner.panel)}
      stroke={accent}
      strokeWidth={useMarkStroke()}
      fill={useCopyFill()}
    />
  );
}
