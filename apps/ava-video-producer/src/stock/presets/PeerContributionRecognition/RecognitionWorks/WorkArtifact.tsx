import { match } from "ts-pattern";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../recognitionLayout.constants";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = {
  artifact: Input["contributions"][number]["artifact"];
  /** The left edge of the card. */
  x: number;
  accent: string;
};

/** The heaviest mending line, as wide as its marks stand apart. */
const HEAVIEST_REPAIR = 8;

function _getPath({
  artifact,
  x,
}: Readonly<Pick<Props, "artifact" | "x">>): string {
  const { top } = CARD;
  return match(artifact)
    .with("guide", () => {
      return [
        `M${x + 25} ${top + 28} h110`,
        `M${x + 25} ${top + 50} h95`,
        `M${x + 25} ${top + 72} h105`,
      ].join(" ");
    })
    .with("repair", () => {
      return [
        `M${x + 35} ${top + 50} h90`,
        `M${x + 70} ${top + 22} v56`,
        `M${x + 90} ${top + 22} v56`,
      ].join(" ");
    })
    .with("drawing", () => {
      return [
        `M${x + 28} ${top + 76} l45 -52 l60 52 Z`,
        `M${x + 73} ${top + 24} v52`,
      ].join(" ");
    })
    .exhaustive();
}

/** What kind of work it is: written steps, a mended seam or a sketch. */
export function WorkArtifact({
  artifact,
  x,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const quiet = useQuietLineColor({ accent, on: "surface" });
  const thin = useCappedStroke("default");
  return (
    <g data-artifact={artifact}>
      <SteadyShape
        shape={{ kind: "path", d: _getPath({ artifact, x }) }}
        profile={sketch.shape}
        stroke={quiet}
        strokeWidth={
          artifact === "repair"
            ? Math.min(2 * scales.stroke(stroke.heavy), HEAVIEST_REPAIR)
            : thin
        }
      />
    </g>
  );
}
