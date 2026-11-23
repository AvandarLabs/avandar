import { Eyebrow } from "../../graphics-common/Eyebrow";
import { Pill } from "../../graphics-common/Pill";
import { getNetworkGraphHeaderLayout } from "../../presets/NetworkGraph/getNetworkGraphHeaderLayout";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { NetworkHeadingData } from "./NetworkGraph.types";
import type { ReactNode } from "react";

type Props = NetworkHeadingData;

/** Renders the network heading layer with its shared preflight geometry. */
export function NetworkHeading(options: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const semantic = GraphicThemeHooks.useGraphicTokens();
  const { pill, headingSlot, countSlot } = getNetworkGraphHeaderLayout({
    input: options.input,
    theme: { ...theme, semantic },
    canvas: { width: 960, height: 600 },
  });
  return (
    <>
      <Eyebrow slotContext={headingSlot}>{headingSlot.text}</Eyebrow>
      <Pill {...pill} slotContext={countSlot} color={options.accent} />
    </>
  );
}
