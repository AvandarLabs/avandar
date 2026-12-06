import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "../ReleaseRepairObligations.schema";

type PageOptions = {
  input: Input;
  artifactX: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

type Page = {
  rect: { x: number; y: number; width: number; height: number };
  radius: number;
  strokeWidth: number;
  container: TextFitContainer;
};

/**
 * Shares the page rectangle, stroke and radius between ReleaseArtifactSurface
 * painting the backdrop and ReleaseIssueCaptionAndResolution fitting its text.
 */
export function getReleasePage({
  input,
  artifactX,
  tokens,
  scales,
}: Readonly<PageOptions>): Page {
  const rect = { x: artifactX, y: 100, width: 300, height: 298 };
  const radius = scales.corner(
    input.artifact.kind === "guide" ? 3 : tokens.corner.panel,
  );
  const strokeWidth = scales.stroke(tokens.stroke.default);
  return {
    rect,
    radius,
    strokeWidth,
    container: {
      left: rect.x,
      top: rect.y,
      width: rect.width,
      height: rect.height,
      radius,
      stroke: strokeWidth / 2,
    },
  };
}
