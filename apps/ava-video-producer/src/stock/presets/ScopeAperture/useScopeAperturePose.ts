import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";

type Pose = {
  contraction: number;
  aperture: TextFitContainer;
  settledAperture: TextFitContainer;
};

function _getApertureBox({
  contraction,
  radius,
  stroke,
}: Readonly<{
  contraction: number;
  radius: number;
  stroke: number;
}>): TextFitContainer {
  return {
    left: Motion.mix({ t: contraction, from: 60, to: 240 }),
    top: Motion.mix({ t: contraction, from: 140, to: 150 }),
    width: Motion.mix({ t: contraction, from: 840, to: 480 }),
    height: Motion.mix({ t: contraction, from: 380, to: 360 }),
    radius,
    stroke,
  };
}

/** Supplies the outline and its topics with one shared contraction pose. */
export function useScopeAperturePose(frame: number): Pose {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const contraction = motion.ramp(
    frame,
    36,
    motion.scale(72),
    motion.travel.easing,
  );
  const radius = scales.corner(tokens.corner.cell);
  const stroke = scales.stroke(tokens.stroke.default) / 2;
  return {
    contraction,
    aperture: _getApertureBox({ contraction, radius, stroke }),
    settledAperture: _getApertureBox({ contraction: 1, radius, stroke }),
  };
}
