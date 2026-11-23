import { getTextRunFromText } from "../../textMetrics/getTextRunFromText";
import { getTextPresentationFromRun } from "../../textMetrics/theme/getTextPresentationFromRun";
import { getScalarTextFromChildren } from "./getScalarTextFromChildren";
import type { TextStyle } from "../../textMetrics/textMetrics.types";
import type { ResolvedTypeStyle } from "../../videoTheme/videoTheme.types";
import type { ReactNode } from "react";

type Props = {
  x: number;
  y: number;
  anchor: "start" | "middle" | "end";
  role: Readonly<ResolvedTypeStyle>;
  style: Readonly<TextStyle>;
  children: ReactNode;
  filter?: string;
  fill?: string;
};

function _getPresentation({
  style,
  children,
  anchor,
}: Readonly<Pick<Props, "style" | "children" | "anchor">>) {
  const text = getScalarTextFromChildren(children);
  const measured = getTextRunFromText({ text, style });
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
      style={presentation.attributes}
      aria-label={text}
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
