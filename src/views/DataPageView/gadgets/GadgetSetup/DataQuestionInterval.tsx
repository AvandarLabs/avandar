import { useLingui } from "@lingui/react/macro";
import { ChoiceRow } from "./ChoiceRow";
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

/** Chooses the interval for a date group in the question. */
export function DataQuestionInterval({
  question,
  onChange,
}: Pick<QuestionFieldProps, "question" | "onChange">): ReactNode {
  const { t } = useLingui();
  const { by } = question;
  return by?.every ? (
    <ChoiceRow<NonNullable<NonNullable<DataQuestion.T["by"]>["every"]>>
      label={t`Every`}
      value={by.every}
      data={[
        { value: "day", label: t`Day` },
        { value: "week", label: t`Week` },
        { value: "month", label: t`Month` },
        { value: "quarter", label: t`Quarter` },
        { value: "year", label: t`Year` },
      ]}
      onChange={(every) => {
        return onChange({ ...question, by: { ...by, every } });
      }}
    />
  ) : null;
}
