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

/** Chooses the field used to group a gadget's result. */
export function DataQuestionBy({
  question,
  columns,
  onChange,
}: QuestionFieldProps): ReactNode {
  const { t } = useLingui();
  const { by, splitBy, order, ...base } = question;
  const groupable = columns.filter((column) => {
    return (
      AvaDataType.isText(column.dataType) ||
      column.dataType === "date" ||
      column.dataType === "timestamp"
    );
  });
  const groupOptions = groupable.map((column) => {
    return { value: JSON.stringify(column.name), label: column.name };
  });
  const onGroupChange = (key: string | null): void => {
    const column = groupable.find((item) => {
      return JSON.stringify(item.name) === key;
    });
    if (!column) {
      onChange(base);
      return;
    }
    const date = column.dataType === "date" || column.dataType === "timestamp";
    onChange({
      ...base,
      by: date
        ? { columnName: column.name, every: "month" }
        : { columnName: column.name },
      ...(splitBy && splitBy !== column.name ? { splitBy } : {}),
      ...(!date && order ? { order } : {}),
    });
  };
  return (
    <Select
      label={t`By`}
      value={by ? JSON.stringify(by.columnName) : "null"}
      allowDeselect={false}
      data={[{ value: "null", label: t`Nothing, one total` }, ...groupOptions]}
      onChange={onGroupChange}
    />
  );
}
