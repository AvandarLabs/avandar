import { useVideoProps } from "../../videoThemeHelpers";
import type { ReactNode } from "react";

/** Renders the resolved ProgressBar height for VideoThemeProvider tests. */
export function VideoThemeBarProbe({
  height,
}: Readonly<{ height?: number }>): ReactNode {
  const props = useVideoProps({
    name: "ProgressBar",
    props: { height },
  });
  return <span>{props.height}</span>;
}
