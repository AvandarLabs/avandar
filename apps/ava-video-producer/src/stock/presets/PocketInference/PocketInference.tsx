import { SketchedShape } from "../../primitives/SketchedShape";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DeviceCopy } from "./DeviceCopy";
import { InternalWriting } from "./InternalWriting";
import { ModelCartridge } from "./ModelCartridge/ModelCartridge";
import { usePocketDeviceContainer } from "./usePocketEnclosures";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./PocketInference.schema";
import type { ReactNode } from "react";
/** Complete contained computation illustration input. */
export type Props = GraphicProps & { input: Input };
/**
 * The complete illustrated computation stays inside one stable device
 * silhouette.
 */
export function PocketInference({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const phone = input.deviceShape === "phone";
  const device = usePocketDeviceContainer(input.deviceShape);
  return (
    <g>
      <StockRect
        data-device-boundary={input.deviceShape}
        x={device.left}
        y={device.top}
        width={device.width}
        height={device.height}
        rx={device.radius}
        fill={tokens.color.surface}
        stroke={tokens.color.line}
        strokeWidth={device.stroke * 2}
      />
      {input.deviceShape === "laptop" ? (
        <SketchedShape
          shape={{ kind: "path", d: "M142 504 h676 l30 8 h-736 z" }}
          profile={tokens.sketch.shape}
          fill={tokens.color.elevated}
          stroke={tokens.color.line}
        />
      ) : (
        <SketchedShape
          shape={{ kind: "path", d: phone ? "M438 100 h84" : "M466 100 h28" }}
          profile={tokens.sketch.shape}
          stroke={tokens.color.inactive}
          strokeWidth={scales.stroke(tokens.stroke.emphasis)}
        />
      )}
      <g data-processing-content="inside-device">
        <ModelCartridge {...{ frame, input, accent }} />
        <InternalWriting {...{ frame, input, accent }} />
      </g>
      <DeviceCopy input={input} />
    </g>
  );
}
