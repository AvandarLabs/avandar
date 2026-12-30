import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import type { ReactNode } from "react";

type Column = { name: string; dataType: AvaDataType.T };
type QuestionFieldProps = Readonly<{
  question: DataQuestion.T;
  columns: readonly Column[];
  onChange: (nextQuestion: DataQuestion.T) => void;
  numberOnly?: boolean;
}>;

/** Chooses the category used to split results into a second series. */
export function DataQuestionSplit({
  question,
  columns,
  onChange,
}: QuestionFieldProps): ReactNode {
  const { t } = useLingui();
  const { by, splitBy } = question;
  const text = columns.filter((column) => {
    return AvaDataType.isText(column.dataType);
  });
  return (
    <Select
      label={t`Split into colors by`}
      clearable
      value={splitBy ?? null}
      data={text
        .filter((column) => {
          return column.name !== by?.columnName;
        })
        .map((column) => {
          return column.name;
        })}
      onChange={(columnName) => {
        const { splitBy: _previous, ...rest } = question;
        onChange(columnName ? { ...rest, splitBy: columnName } : rest);
      }}
    />
  );
}
