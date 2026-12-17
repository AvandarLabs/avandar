import { getFontSizeFromStep } from "../theme/getFontSizeFromStep";
import type {
  ResolvedTypeStyle,
  ResolvedVideoTheme,
} from "../../videoTheme/videoTheme.types";

type GetEffectiveStockTextStyleOptions = {
  role: Readonly<ResolvedTypeStyle>;
  codeRole: Readonly<ResolvedTypeStyle>;
  fontSizes: ResolvedVideoTheme["mantine"]["fontSizes"];
  size?: string;
  fittedSize?: number;
  mono?: boolean;
};

/**
 * Resolves the raw stock role, actual authored size and optional code face.
 * Mono substitutes only family identity. Weight, spacing, case and color
 * remain those of the authored role. Fitted size overrides a scale step.
 */
export function getEffectiveStockTextStyle({
  role,
  codeRole,
  fontSizes,
  size,
  fittedSize,
  mono = false,
}: Readonly<GetEffectiveStockTextStyleOptions>): {
  role: ResolvedTypeStyle;
  fontSize: number;
} {
  return {
    role: mono
      ? { ...role, fontId: codeRole.fontId, fontFamily: codeRole.fontFamily }
      : role,
    fontSize:
      fittedSize ??
      (size === undefined
        ? role.fontSize
        : getFontSizeFromStep({ fontSizes, step: size })),
  };
}
