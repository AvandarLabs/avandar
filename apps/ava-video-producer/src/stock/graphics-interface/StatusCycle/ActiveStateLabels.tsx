import { Text } from "../../graphics-common/Text";
import { STATE_SIZE } from "./StatusCycle.constants";
import { useStatusPanelFit } from "./useStatusPanelFit";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

const STATE_CLASSIC_REFERENCE = {
  label: { fontId: "arial", fontSize: 37, width: 398 },
  detail: { fontId: "arial", fontSize: 18, width: 398 },
} as const;

function _getStateLabelFit({
  index,
  field,
  panelFit,
}: Readonly<{
  index: number;
  field: keyof typeof STATE_CLASSIC_REFERENCE;
  panelFit: ReturnType<typeof useStatusPanelFit>;
}>): TextFitHint {
  return {
    ...panelFit,
    slotId: `states.${index}.${field}`,
    fieldPath: ["states", index, field],
    classicReference: STATE_CLASSIC_REFERENCE[field],
  };
}

/** Renders the active state labels layer for StatusCycle. */
export function ActiveStateLabels(props: Readonly<Props>): ReactNode {
  const panelFit = useStatusPanelFit();
  return (
    <>
      {props.states.map((state, i) => {
        const opacity =
          props.motion.ramp(props.frame, state.at, props.motion.chip) *
          (i < props.states.length - 1
            ? 1 -
              props.motion.ramp(
                props.frame,
                props.states[i + 1].at,
                props.motion.chip,
              )
            : 1);
        return (
          <g key={state.label} opacity={opacity}>
            <Text
              role="title"
              x={338}
              y={277}
              size={STATE_SIZE}
              fit={_getStateLabelFit({ index: i, field: "label", panelFit })}
              fill={
                i === props.states.length - 1 ? props.accent : props.color.text
              }
            >
              {state.label}
            </Text>
            <Text
              role="label"
              x={338}
              y={310}
              fill={props.color.textMuted}
              fit={_getStateLabelFit({ index: i, field: "detail", panelFit })}
            >
              {state.detail}
            </Text>
          </g>
        );
      })}
    </>
  );
}
