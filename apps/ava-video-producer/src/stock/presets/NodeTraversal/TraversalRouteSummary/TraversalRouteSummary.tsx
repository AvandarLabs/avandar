import { getTextRunFromText } from "../../../../textMetrics/getTextRunFromText";
import { getTextStyleFromTypeStyle } from "../../../../textMetrics/theme/getTextStyleFromTypeStyle/getTextStyleFromTypeStyle";
import { GRAPHIC_WIDTH } from "../../../graphics-common/graphicCanvas.constants";
import { Pill } from "../../../graphics-common/Pill";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getLegacyWidthFromText } from "../../legacy/getLegacyWidthFromText/getLegacyWidthFromText";
import { RouteSummaryCard } from "./RouteSummaryCard";
import type { ReactNode } from "react";

type Props = {
  label: string;
  reserveLabel: string;
  accent: string;
};
const SUMMARY_TOP = 44;
const SHORT_PILL_WIDTH = 152;
const SHORT_TEXT_LIMIT = 140;
const LONG_TEXT_LIMIT = 356;
const PILL_TEXT_PADDING = 20;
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
 * Keeps short route badges compact and long authored summaries in the header.
 * Widths are measured at the pill role's size, so the badge fits the text
 * the theme draws. The Card values are read before the shape is chosen, so
 * every render reports them whichever shape it draws.
 */
export function TraversalRouteSummary({
  label,
  reserveLabel,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const card = GraphicThemeHooks.useGraphicProps({
    name: "Card",
    props: {},
  });
  const right = GRAPHIC_WIDTH - tokens.layout.graphic.margin;
  const pillWidth = _buildPillWidthFromTextWidth(
    _getRouteWidth({ label: reserveLabel, role: tokens.text.graphic.pill }),
  );
  if (pillWidth === undefined) {
    return (
      <RouteSummaryCard
        label={label}
        reserveLabel={reserveLabel}
        accent={accent}
        right={right}
        card={card}
      />
    );
  }
  return (
    <Pill
      x={right - pillWidth}
      y={SUMMARY_TOP}
      width={pillWidth}
      text={label}
      fit={{ slotId: "header.route", fieldPath: ["route"] }}
      color={accent}
    />
  );
}
