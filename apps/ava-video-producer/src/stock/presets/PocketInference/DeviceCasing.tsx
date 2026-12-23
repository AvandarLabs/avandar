import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePocketDeviceContainer } from "./usePocketEnclosures";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";

type Props = { deviceShape: Input["deviceShape"] };

/** The widest speaker slot that stays clear of the arriving cartridge. */
const MAX_SLOT_WIDTH = 8;

/** The fixed device everything happens in. */
export function DeviceCasing({ deviceShape }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const device = usePocketDeviceContainer(deviceShape);
  const isPhone = deviceShape === "phone";
  return (
    <>
      <SteadyRect
        data-device-boundary={deviceShape}
        x={device.left}
        y={device.top}
        width={device.width}
        height={device.height}
        rx={device.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={device.stroke * 2}
      />
      {deviceShape === "laptop" ? (
        <SteadyShape
          shape={{ kind: "path", d: "M142 504 h676 l30 8 h-736 z" }}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={tokens.color.line}
        />
      ) : (
        <SteadyShape
          shape={{
            kind: "path",
            d: isPhone ? "M438 100 h84" : "M466 100 h28",
          }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
          strokeWidth={Math.min(
            scales.stroke(tokens.stroke.emphasis),
            MAX_SLOT_WIDTH,
          )}
        />
      )}
    </>
  );
}
