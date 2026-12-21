import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { FitText } from "../../primitives/FitText/FitText";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint";
import { getWrappedSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = { index: number; text: string; card: TextFitContainer };

function _getNoteLabel({ text, card }: Readonly<Props>) {
  return {
    text,
    x: card.left + 16,
    y: card.top + 27,
    width: 288,
    fontSize: 16,
    maxLines: 3,
    breakLongWords: true,
    normalizeWhitespace: true,
  } as const;
}

function useFeedbackNoteCheck({ index, text, card }: Readonly<Props>) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const collector = useTextFitCollector();
  const { text: roles, sketch } = GraphicThemeHooks.useGraphicTokens();
  const role = roles.graphic.data;
  const fieldPath = ["rounds", index, "feedback"];
  const slotId = `rounds.${index}.feedback`;
  const motion = getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "entrance"],
    neighbors: [
      {
        item: "feedback-refinement",
        slotId,
        fieldPath,
        tokenPath: "sketch.box",
      },
    ],
  });
  const slot = getWrappedSlotFromHint({
    ..._getNoteLabel({ index, text, card }),
    item: "feedback-refinement",
    tokenPath: "text.graphic.data",
    role,
    hint: {
      slotId,
      fieldPath,
      container: card,
      unsupportedGeometry: sketch.box.roughness ? "rough-box" : undefined,
    },
  });
  // Classic historically draws the authored pose even on uncertified curves.
  const keepsClassicPose =
    /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
       Classic draws the authored pose on curves that curated text refuses. */
    motion && VIDEO_FONT_REGISTRY[role.fontId].source !== "curated";
  return (
    keepsClassicPose ||
    measureSlotForPaint({
      collector,
      slot: { ...slot, ...motion },
    })
  );
}

/** Measures the note's live box and certifies the curves that move it. */
export function FeedbackNoteLabel({
  index,
  text,
  card,
}: Readonly<Props>): ReactNode {
  const { color } = GraphicThemeHooks.useGraphicTokens();
  const props = { index, text, card };
  const checked = useFeedbackNoteCheck(props);
  const fit = { slotId: `rounds.${index}.feedback`, skip: true };
  return checked ? (
    <FitText {..._getNoteLabel(props)} fit={fit} color={color.highlight} />
  ) : null;
}
