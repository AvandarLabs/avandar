import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextRun,
  TextStyle,
} from "../../../textMetrics/textMetrics.types";
import type { SingleLineTextSlot } from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { ReactNode } from "react";

/** Data attribute tag identifying a raw coordination key or token ordinal. */
export type CoordinationKeyDataAttribute =
  | "open-place-key"
  | "place-key"
  | "team-legend-key"
  | "assignment-key"
  | "team-key";

type Props = {
  slot: SingleLineTextSlot;
  x: number;
  y: number;
  fill: string;
  dataAttribute: CoordinationKeyDataAttribute;
  dataValue?: string;
  style: Readonly<TextStyle>;
  run: Readonly<TextRun> | undefined;
};

function _getDataAttributes(
  dataAttribute: CoordinationKeyDataAttribute,
  dataValue?: string,
): Readonly<Record<string, string | boolean>> {
  return { [`data-${dataAttribute}`]: dataValue ?? true };
}

/** Paints checked generic key or ordinal spans at exact baseline coords. */
export function GenericCoordinationKey({
  slot,
  x,
  y,
  fill,
  dataAttribute,
  dataValue,
  style,
  run,
}: Readonly<Props>): ReactNode {
  const presentation = getTextPresentationFromRun({ style, run });
  const anchorOffset = (run?.advance ?? 0) / 2;
  const dataProps = _getDataAttributes(dataAttribute, dataValue);
  return (
    <text
      {...dataProps}
      data-text-slot={slot.slotId}
      aria-label={slot.text}
      style={presentation.attributes}
      textAnchor="start"
      fill={fill}
    >
      {presentation.profile === "generic"
        ? presentation.spans.map((span, spanIndex) => {
            return (
              <tspan
                key={`${span.start}:${spanIndex}`}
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
