import { getLongRuleDyFromOutput } from "./getLongRuleDyFromOutput";
import { getOutputValuesFromSource } from "./getOutputValuesFromSource";
import { getRulerXFromValue } from "./getRulerXFromValue";
import { getRuleText } from "./getRuleText";
import { ROWS } from "./rehearsalLayout.constants";
import type { ResolvedTypeStyle } from "../../../videoTheme/videoTheme.types";
import type { SourceValue } from "./getRehearsalStateFromInputAndFrame";
import type { Input } from "./LinkedParameterRehearsal.schema";
import type { RehearsalRow } from "./RehearsalRow";
import type { ComponentProps } from "react";

/** What a row draws, apart from what every row shares. */
export type Row = Pick<
  ComponentProps<typeof RehearsalRow>,
  | "outputId"
  | "lane"
  | "y"
  | "content"
  | "value"
  | "resting"
  | "witnesses"
  | "isFixed"
  | "rule"
> & { key: string; pointerX: number };

type Options = {
  input: Input;
  state: SourceValue;
  /** Other values of the source whose text has to fit as well. */
  witnesses: readonly SourceValue[];
  /** The type rules are set in. */
  role: ResolvedTypeStyle;
};

function _getSourceRow({
  input: { source },
  state,
  witnesses,
}: Readonly<Options>): Row {
  const { value } = state;
  return {
    key: "source",
    outputId: undefined,
    lane: ["source"],
    y: ROWS.source,
    content: source,
    value,
    pointerX: getRulerXFromValue({ ...source, value }),
    resting: source,
    witnesses,
    isFixed: false,
    rule: undefined,
  };
}

function _getOutputRow({
  input: { source, outputs, showRules },
  state,
  witnesses,
  role,
  index,
}: Readonly<Options & { index: number }>): Row {
  const output = outputs[index];
  const isFixed = output.multiplier === 0;
  const { value, resting } = getOutputValuesFromSource({
    output,
    source,
    value: state.value,
  });
  const getFollowing = ({ isMoving, value: sourceValue }: SourceValue) => {
    const other = { output, source, value: sourceValue };
    return { isMoving, value: getOutputValuesFromSource(other).value };
  };
  return {
    key: `output-${output.id}`,
    outputId: output.id,
    lane: ["outputs", index],
    y: ROWS.firstOutput + index * ROWS.step,
    content: output,
    value,
    pointerX: getRulerXFromValue({ ...output, value }),
    resting,
    witnesses: isFixed ? [] : witnesses.map(getFollowing),
    isFixed,
    rule: showRules
      ? {
          outputId: output.id,
          index,
          text: getRuleText({ output, source }),
          longRuleDy: getLongRuleDyFromOutput({ output, source, role }),
        }
      : undefined,
  };
}

/** The source and its outputs on a frame, from the top. */
export function getRowsFromInput(options: Readonly<Options>): Row[] {
  return [
    _getSourceRow(options),
    ...options.input.outputs.map((_output, index) => {
      return _getOutputRow({ ...options, index });
    }),
  ];
}
