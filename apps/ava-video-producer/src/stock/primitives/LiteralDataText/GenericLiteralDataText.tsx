import { getLiteralTextRunFromText } from "../../../textMetrics/literalDataText/getLiteralTextRunFromText";
import { getLiteralUnderlinesFromRun } from "../../../textMetrics/literalDataText/getLiteralUnderlinesFromRun";
import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { LiteralUnderline } from "../../../textMetrics/literalDataText/getLiteralUnderlinesFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { TextPresentationSpan } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  value: string;
  x: number;
  y: number;
  color?: string;
  highlight: string;
  role: ResolvedTypeStyle;
  style: TextStyle;
  run?: TextRun;
  slotId?: string;
}>;
function _getMeasuredPresentation({ value, style, run }: Props) {
  const measured = run
    ? { ok: true as const, value: run }
    : getLiteralTextRunFromText({ text: value, style });
  if (!measured.ok) {
    throw new Error(`Invalid literal data: ${JSON.stringify(measured.issues)}`);
  }
  const underlines = getLiteralUnderlinesFromRun(measured.value);
  if (!underlines.ok) {
    throw new Error(
      `Invalid literal underline: ${JSON.stringify(underlines.issues)}`,
    );
  }
  return {
    underlines: underlines.value,
    presentation: getTextPresentationFromRun({ style, run: measured.value }),
  };
}
function _getSpan(
  props: Props,
  span: TextPresentationSpan,
  index: number,
): ReactNode {
  const isWhitespace = /\s/u.test(props.value.slice(span.start, span.end));
  return (
    <tspan
      key={`${span.start}:${index}`}
      x={props.x + span.x}
      y={props.y + span.y}
      fontFamily={span.fontFamily}
      fontWeight={span.fontWeight}
      letterSpacing={span.letterSpacing}
      fill={isWhitespace ? props.highlight : undefined}
      stroke={
        isWhitespace && props.role.strokeWidth ? props.highlight : undefined
      }
    >
      {span.text}
    </tspan>
  );
}
function _getGlyphs(
  props: Props,
  presentation: ReturnType<typeof getTextPresentationFromRun>,
): ReactNode {
  const { value, role, color } = props;
  return (
    <text
      style={presentation.attributes}
      aria-label={value}
      data-literal-value={value}
      data-text-slot={props.slotId}
      xmlSpace="preserve"
      fill={color ?? role.color}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      stroke={role.strokeWidth ? (color ?? role.color) : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, index) => {
            return _getSpan(props, span, index);
          })
        : null}
    </text>
  );
}
function _getUnderlines(
  props: Props,
  underlines: readonly LiteralUnderline[],
): ReactNode {
  return (
    <g
      aria-hidden="true"
      fill={props.highlight}
      fillOpacity={props.role.alpha < 1 ? props.role.alpha : undefined}
    >
      {underlines.map(({ start, bounds }, index) => {
        return (
          <rect
            key={`${start}:${index}`}
            data-literal-underline=""
            x={props.x + bounds.xMin}
            y={props.y + bounds.yMin}
            width={bounds.width}
            height={bounds.height}
          />
        );
      })}
    </g>
  );
}
/** Paints measured literal glyphs and post-table underline rectangles. */
export function GenericLiteralDataText(props: Props): ReactNode {
  const { presentation, underlines } = _getMeasuredPresentation(props);
  return (
    <g>
      {_getGlyphs(props, presentation)}
      {_getUnderlines(props, underlines)}
    </g>
  );
}
