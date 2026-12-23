import { getTextRunFromText } from "../../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { GRAPHIC_WIDTH } from "../../../graphics-common/graphicCanvas.constants";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLegacyWidthFromText } from "../../legacy/getLegacyWidthFromText/getLegacyWidthFromText";
import {
  CARD_FONT_SIZE,
  CARD_MAX_LINES,
  CARD_WIDTH,
  SUMMARY_TOP,
} from "./TraversalRouteSummary.constants";

const SHORT_PILL_WIDTH = 152;
const SHORT_TEXT_LIMIT = 140;
const LONG_TEXT_LIMIT = 356;
const PILL_TEXT_PADDING = 20;

/** The room one route summary takes in the header. */
type RouteSummaryBox = Readonly<{
  left: number;
  top: number;
  right: number;
  bottom: number;
  /** Set when the route fits a pill, undefined when it needs a card. */
  pillWidth: number | undefined;
}>;

/**
 * The badge width for a measured text width, or undefined when the text needs a
 * card.
 */
function _buildPillWidthFromTextWidth(textWidth: number): number | undefined {
  return textWidth <= SHORT_TEXT_LIMIT
    ? SHORT_PILL_WIDTH
    : textWidth <= LONG_TEXT_LIMIT
      ? Math.ceil(textWidth + PILL_TEXT_PADDING - 1e-9)
      : undefined;
}

function _getRouteWidth({
  label,
  role,
}: Readonly<{
  label: string;
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["pill"];
}>): number {
  const style = getTextStyleFromTypeStyle({
    role,
    sizePx: role.fontSize,
    defaultLineHeight: 1.3,
  });
  if (!style.ok) {
    return Infinity;
  }
  /* oxlint-disable-next-line video-theme/no-preset-profile-branches --
     The Classic pill width comes from the frozen monospace estimate. */
  if (style.value.profile === "classic") {
    return getLegacyWidthFromText({
      text: label,
      fontSize: role.fontSize,
      mono: true,
    });
  }
  const run = getTextRunFromText({ text: label, style: style.value });
  if (!run.ok) {
    return Infinity;
  }
  const { advance, inkBounds } = run.value;
  return (
    Math.max(
      advance,
      (inkBounds?.xMax ?? 0) - Math.min(0, inkBounds?.xMin ?? 0),
    ) + (role.strokeWidth ?? 0)
  );
}

/**
 * The header box a full route needs: a pill while it fits one, otherwise a
 * card at its tallest. Widths are measured at the pill role's size, so the
 * badge fits the text the theme draws.
 *
 * `TraversalRouteSummary` reads it to choose its shape, and
 * `useTraversalLayout` to keep a moved node label out of the header.
 */
export function useRouteSummaryBox(reserveLabel: string): RouteSummaryBox {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const pill = GraphicThemeHooks.useGraphicProps({ name: "Pill", props: {} });
  const card = GraphicThemeHooks.useGraphicProps({ name: "Card", props: {} });
  const right = GRAPHIC_WIDTH - tokens.layout.graphic.margin;
  const pillWidth = _buildPillWidthFromTextWidth(
    _getRouteWidth({ label: reserveLabel, role: tokens.text.graphic.pill }),
  );
  const cardHeight =
    card.baseHeight +
    CARD_MAX_LINES *
      CARD_FONT_SIZE *
      (tokens.text.graphic.data.lineHeight ?? 1.3);
  return {
    left: right - (pillWidth ?? CARD_WIDTH),
    top: SUMMARY_TOP,
    right,
    bottom: SUMMARY_TOP + (pillWidth === undefined ? cardHeight : pill.height),
    pillWidth,
  };
}
