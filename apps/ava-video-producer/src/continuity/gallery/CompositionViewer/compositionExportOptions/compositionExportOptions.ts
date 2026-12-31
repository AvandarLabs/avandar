import type { ContinuityAppearance } from "../../../continuityAppearance/continuityAppearance";
/**
 * Render flags sent alongside the export theme. Scenes take the caption
 * choice, and continuity compositions also take their appearance settings.
 */
export type CompositionExportOptions =
  | ContinuityAppearance
  | Pick<ContinuityAppearance, "captions">;

/**
 * The options a download may use, or undefined until the active player has
 * acknowledged them. A continuity player must echo the whole draft; a scene
 * player only has to answer for its own id.
 */
export function getExportOptionsFromAcknowledgement(options: {
  id: string;
  isScene: boolean;
  draft: ContinuityAppearance;
  acknowledged: { id: string; options: ContinuityAppearance } | undefined;
}): CompositionExportOptions | undefined {
  const { id, isScene, draft, acknowledged } = options;
  if (acknowledged?.id !== id) {
    return undefined;
  }
  return isScene
    ? { captions: acknowledged.options.captions }
    : JSON.stringify(acknowledged.options) === JSON.stringify(draft)
      ? acknowledged.options
      : undefined;
}
