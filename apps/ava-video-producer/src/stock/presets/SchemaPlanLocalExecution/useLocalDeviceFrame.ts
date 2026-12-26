import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";

type DeviceFrame = {
  x: number;
  y: number;
  width: number;
  height: number;
  rx: number;
  strokeWidth: number;
};

/** Resolves the local device panel's painted box and outline stroke. */
export function useLocalDeviceFrame(): DeviceFrame {
  const { corner, stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return {
    x: 30,
    y: 95,
    width: 540,
    height: 455,
    rx: scales.corner(corner.panel),
    strokeWidth: scales.stroke(stroke.default),
  };
}
