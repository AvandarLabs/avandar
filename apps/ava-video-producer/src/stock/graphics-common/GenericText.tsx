import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { getScalarTextFromChildren } from "./getScalarTextFromChildren";
import type { TextRun, TextStyle } from "../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { ReactNode, SVGProps } from "react";

type Props = {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  role: Readonly<ResolvedTypeStyle>;
  style: Readonly<TextStyle>;
  children: ReactNode;
  filter?: string;
  fill?: string;
  run?: Readonly<TextRun>;
  slotId?: string;
  dataAttributes?: Record<`data-${string}`, unknown>;
  ariaLabel?: string;
  opacity?: SVGProps<SVGTextElement>["opacity"];
  xmlSpace?: SVGProps<SVGTextElement>["xmlSpace"];
};

function _getPresentation({
  style,
  children,
  anchor,
  run,
}: Readonly<Pick<Props, "style" | "children" | "anchor" | "run">>) {
  const text = getScalarTextFromChildren(children);
  const measured = run
    ? { ok: true as const, value: run }
    : getTextRunFromText({ text, style });
  if (!measured.ok) {
    throw new Error(
      `Invalid raw stock text: ${JSON.stringify(measured.issues)}`,
    );
  }
  const presentation = getTextPresentationFromRun({
    style,
    run: measured.value,
  });
  const anchorOffset =
    anchor === "middle"
      ? measured.value.advance / 2
      : anchor === "end"
        ? measured.value.advance
        : 0;
  return { text, presentation, anchorOffset };
}

/** Paints one raw measured line at its authored alphabetic baseline. */
export function GenericText(props: Readonly<Props>): ReactNode {
  const { x, y, role, filter, fill } = props;
  const { text, presentation, anchorOffset } = _getPresentation(props);
  return (
    <text
      {...props.dataAttributes}
      style={presentation.attributes}
      aria-label={props.ariaLabel ?? text}
      xmlSpace={props.xmlSpace}
      opacity={props.opacity}
      data-text-slot={props.slotId}
      textAnchor="start"
      filter={filter}
      fill={fill ?? role.color}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      stroke={role.strokeWidth ? (fill ?? role.color) : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, index) => {
            return (
              <tspan
                key={`${span.start}:${index}`}
                x={x - anchorOffset + span.x}
                y={y + span.y}
                fontFamily={span.fontFamily}
                fontWeight={span.fontWeight}
                letterSpacing={span.letterSpacing}
              >
                {span.text}
              </tspan>
            );
          })
        : null}
    </text>
  );
}
