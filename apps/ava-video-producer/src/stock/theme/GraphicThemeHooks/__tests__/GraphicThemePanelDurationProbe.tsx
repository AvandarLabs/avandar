import { GraphicThemeHooks } from "../GraphicThemeHooks";
import type { ReactNode } from "react";

/** Renders the themed panel duration for graphic theme hook tests. */
export function GraphicThemePanelDurationProbe(): ReactNode {
  return <span>{GraphicThemeHooks.useGraphicMotion().panel}</span>;
}
