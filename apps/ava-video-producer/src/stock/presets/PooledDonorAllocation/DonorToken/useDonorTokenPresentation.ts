import { VIDEO_FONT_REGISTRY } from "../../../../videoTheme/videoFontRegistry/VideoFonts";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DONOR_EARMARK_TAG } from "./DonorEarmarkTag.constants";
import type { getAllocationTokensFromInputAndFrame } from "../getAllocationTokensFromInputAndFrame";

/** The type scale step of the request ordinal printed on an earmark tag. */
const REQUEST_ORDINAL_SIZE = "10";
/** Values needed to derive this visual's layout and appearance. */
type Options = {
  token: ReturnType<typeof getAllocationTokensFromInputAndFrame>[number];
  requestOrdinal: number;
  accent: string;
};

/** Layout and appearance values returned for the current frame. */
type Presentation = {
  token: Options["token"];
  requestOrdinal: Options["requestOrdinal"];
  accent: Options["accent"];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  ordinalSize: number;
  radius: number;
  strokeWidth: number;
  data: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["data"];
  earmarkTag: (typeof DONOR_EARMARK_TAG)[keyof typeof DONOR_EARMARK_TAG];
};

/**
 * Returns donor identity, request ordinal size, earmark tag, and theme values.
 * `DonorToken` calls it once per token and passes the result to
 * `DonorTokenOutline`, `DonorMark`, and `DonorRequestOrdinal`.
 */
export function useDonorTokenPresentation({
  token,
  requestOrdinal,
  accent,
}: Readonly<Options>): Presentation {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const ordinalSize =
    GraphicThemeHooks.useGraphicFontSize(REQUEST_ORDINAL_SIZE);
  const data = tokens.text.graphic.data;
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     The earmark tag has its own shape under curated fonts. */
  const isCurated = VIDEO_FONT_REGISTRY[data.fontId].source === "curated";
  return {
    token,
    requestOrdinal,
    accent,
    tokens,
    scales,
    ordinalSize,
    data,
    earmarkTag: DONOR_EARMARK_TAG[isCurated ? "curated" : "legacy"],
    radius: 17,
    strokeWidth: scales.stroke(tokens.stroke.outline),
  };
}
