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

/** Chooses how the question orders the result groups. */
export function DataQuestionOrder({
  question,
  onChange,
}: Pick<QuestionFieldProps, "question" | "onChange">): ReactNode {
  const { t } = useLingui();
  const { by, splitBy, order } = question;
  return (by || splitBy) && !by?.every ? (
    <ChoiceRow<NonNullable<DataQuestion.T["order"]>>
      label={t`Order`}
      value={order ?? "name"}
      data={[
        { value: "largest", label: t`Largest first` },
        { value: "smallest", label: t`Smallest first` },
        { value: "name", label: t`A to Z` },
      ]}
      onChange={(selectedOrder) => {
        return onChange({ ...question, order: selectedOrder });
      }}
    />
  ) : null;
}
