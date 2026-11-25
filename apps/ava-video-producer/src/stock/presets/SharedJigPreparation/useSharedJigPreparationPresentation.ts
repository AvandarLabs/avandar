import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getJigSceneFromFrame } from "./getJigSceneFromFrame";
import { getSharedJigPreparationTextSlots } from "./getSharedJigPreparationTextSlots/getSharedJigPreparationTextSlots";
import type { TextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { GraphicProps } from "../../graphics-common/graphicCommon.types";
import type { Input } from "./SharedJigPreparation.schema";

/** Inputs for SharedJigPreparation. */
type Options = GraphicProps & { input: Input };

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  frame: Options["frame"];
  input: Options["input"];
  accent: Options["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scene: ReturnType<typeof getJigSceneFromFrame>;
  slots: TextSlot[];
  actionSlotId: "labels.prepare" | "labels.apply" | "labels.retained";
};

/**
 * Returns jig scene state, action timing, checked slots, and theme values for
 * `SharedJigPreparation`, `SharedJigStation`, `JigMakerLabel`.
 */
export function useSharedJigPreparationPresentation({
  frame,
  input,
  accent,
}: Readonly<Options>): Presentation {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scene = getJigSceneFromFrame({ motion, frame, input });
  const slots = getSharedJigPreparationTextSlots({ input, theme });
  const actionSlotId =
    frame < 49
      ? "labels.prepare"
      : frame < 131
        ? "labels.apply"
        : "labels.retained";
  return { frame, input, accent, tokens, scene, slots, actionSlotId };
}
