import { prop } from "@avandar/utils";
import { useMemo } from "react";
import { getSteadySketchProfile } from "../../../stock/primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import { getSketchPathsFromShape } from "../../../videoTheme/getSketchPathsFromShape/getSketchPathsFromShape";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getSignalRoute } from "./getSignalRoute/getSignalRoute";
import { getLineFromPath } from "./lineLengthHelpers/lineLengthHelpers";
import type { ContinuityAnchor } from "../../continuitySchema/continuitySchema";
import type { LinePoint } from "./lineLengthHelpers/lineLengthHelpers";

/**
 * The whole way of a signal's line as it is painted, smooth or by hand, from
 * the marked control to the port on a still picture's card.
 */
export function useSignalLine({
  source,
  card,
  port,
}: Readonly<{
  source: ContinuityAnchor;
  card: ContinuityAnchor;
  port: ContinuityAnchor;
}>): LinePoint[] {
  const { bend, strokeWidth } = useVideoProps({ name: "Connector", props: {} });
  const { sketch } = useVideoTokens();
  return useMemo(() => {
    const d = getSignalRoute({ source, port, card, bend });
    const shape = { kind: "path", d } as const;
    // Neither the color nor the width moves a hand-drawn point.
    const paint = { stroke: "currentcolor", strokeWidth, fill: "none" };
    const profile = getSteadySketchProfile({
      shape,
      paint,
      profile: sketch.shape,
    });
    const sketched = getSketchPathsFromShape({ shape, paint, profile });
    return getLineFromPath(
      sketched.length ? sketched.map(prop("d")).join(" ") : d,
    );
  }, [source, port, card, bend, strokeWidth, sketch.shape]);
}
