import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { ClassicTextMetrics } from "../compatibility/ClassicTextMetrics/ClassicTextMetrics";
import type { TextStyle } from "../textMetrics.types";

/** Frozen geometry policy and authored role retained for legacy consumers. */
export type ClassicThemeTextStyle = {
  profile: "classic";
  role: ResolvedTypeStyle;
  fontSize: number;
  lineHeight: number;
  tracking: number;
  metrics: typeof ClassicTextMetrics;
};

/** Role-selected geometry. Consumers must branch before measuring text. */
export type ThemeTextStyle = ClassicThemeTextStyle | TextStyle;
