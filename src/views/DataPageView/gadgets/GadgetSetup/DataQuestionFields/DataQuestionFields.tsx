import { Stack } from "@mantine/core";
import { DataQuestionBy } from "../DataQuestionBy";
import { DataQuestionInterval } from "../DataQuestionInterval";
import { DataQuestionOrder } from "../DataQuestionOrder";
import { DataQuestionShow } from "../DataQuestionShow";
import { DataQuestionSplit } from "../DataQuestionSplit";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import type { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { ReactNode } from "react";

type Column = { name: string; dataType: AvaDataType.T };
type QuestionFieldProps = Readonly<{
  question: DataQuestion.T;
  columns: readonly Column[];
  onChange: (nextQuestion: DataQuestion.T) => void;
  numberOnly?: boolean;
}>;

/** Edits a structured gadget question after its dataset is chosen. */
export function DataQuestionFields({
  question,
  ...fieldProps
}: QuestionFieldProps): ReactNode {
  return (
    <Stack gap="xs">
      <DataQuestionShow question={question} {...fieldProps} />
      {!fieldProps.numberOnly && question.show.type !== "every_row" ? (
        <>
          <DataQuestionBy question={question} {...fieldProps} />
          <DataQuestionInterval question={question} {...fieldProps} />
          <DataQuestionSplit question={question} {...fieldProps} />
          <DataQuestionOrder question={question} {...fieldProps} />
        </>
      ) : null}
    </Stack>
  );
}
