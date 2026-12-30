import { Stack } from "@mantine/core";
import { DataQuestionBy } from "./DataQuestionBy";
import { DataQuestionInterval } from "./DataQuestionInterval";
import { DataQuestionOrder } from "./DataQuestionOrder";
import { DataQuestionShow } from "./DataQuestionShow";
import { DataQuestionSplit } from "./DataQuestionSplit";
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
export function DataQuestionFields(props: QuestionFieldProps): ReactNode {
  const { question, numberOnly = false } = props;
  return (
    <Stack gap="xs">
      <DataQuestionShow {...props} />
      {!numberOnly && question.show.type !== "every_row" ? (
        <>
          <DataQuestionBy {...props} />
          <DataQuestionInterval {...props} />
          <DataQuestionSplit {...props} />
          <DataQuestionOrder {...props} />
        </>
      ) : null}
    </Stack>
  );
}
