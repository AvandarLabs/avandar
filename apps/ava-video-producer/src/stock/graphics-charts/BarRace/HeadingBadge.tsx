import { useMemo } from "react";
import {
  useVideoThemeContext,
  VideoThemeContext,
} from "../../../videoTheme/videoThemeHelpers";
import { Pill } from "../../graphics-common/Pill";
import { getSteadySketchProfile } from "../../primitives/SteadyShape/getSteadySketchProfile/getSteadySketchProfile";
import type { VideoThemeContextValue } from "../../../videoTheme/videoThemeHelpers";
import type { ReactNode } from "react";

type Props = { text: string; color: string };

const BOX = { x: 748, y: 44, width: 148 } as const;

/** The surrounding theme with a hand-drawn box that stays in its place. */
function _makeSteadyTheme({
  context,
  color,
}: Readonly<{
  context: VideoThemeContextValue;
  color: string;
}>): VideoThemeContextValue {
  const { theme } = context;
  const { sketch, stroke } = theme.semantic;
  const { height } = theme.components.Pill;
  const box = getSteadySketchProfile({
    shape: { kind: "rect", ...BOX, height },
    profile: sketch.box,
    // How wide the outline is does not change where it runs.
    paint: { stroke: color, strokeWidth: stroke.outline, fill: color },
  });
  return {
    ...context,
    theme: {
      ...theme,
      semantic: { ...theme.semantic, sketch: { ...sketch, box } },
    },
  };
}

/**
 * The note in the corner that the figures are made up. A rough theme draws
 * its outline by hand, but never as far as the names under it.
 */
export function HeadingBadge({ text, color }: Readonly<Props>): ReactNode {
  const context = useVideoThemeContext();
  const isRough = Boolean(context?.theme.semantic.sketch.box.roughness);
  const steady = useMemo(() => {
    return context && isRough ? _makeSteadyTheme({ context, color }) : context;
  }, [context, isRough, color]);
  return (
    <VideoThemeContext.Provider value={steady}>
      <Pill {...BOX} {...{ text, color }} />
    </VideoThemeContext.Provider>
  );
}
