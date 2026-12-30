import { Select } from "@avandar/ui";
import { isDefined } from "@avandar/utils";
import { useLingui } from "@lingui/react/macro";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import type { ReactNode } from "react";

type Column = { name: string; dataType: AvaDataType.T };
type Props = {
  question: DataQuestion.T;
  columns: readonly Column[];
  onChange: (nextQuestion: DataQuestion.T) => void;
  numberOnly?: boolean;
};

type ShowOption = { label: string; show: DataQuestion.T["show"] };

function _showKey(show: DataQuestion.T["show"]): string {
  return JSON.stringify([
    show.type,
    "columnName" in show ? show.columnName : null,
  ]);
}

function _withoutGrouping(question: DataQuestion.T): DataQuestion.T {
  const { by: _by, splitBy: _splitBy, order: _order, ...base } = question;
  return base;
}

function useShowOptions({
  columns,
  numberOnly,
}: Readonly<Pick<Props, "columns" | "numberOnly">>): ShowOption[] {
  const { t } = useLingui();
  const numeric = columns.filter((column) => {
    return AvaDataType.isNumeric(column.dataType);
  });
  const shows: Array<ShowOption | undefined> = [
    { label: t`How many rows`, show: { type: "rows" } },
    ...numeric.flatMap<ShowOption>(({ name }) => {
      return [
        { label: t`Total ${name}`, show: { type: "sum", columnName: name } },
        { label: t`Average ${name}`, show: { type: "avg", columnName: name } },
        ...(!numberOnly
          ? ([
              {
                label: t`Highest ${name}`,
                show: { type: "max", columnName: name },
              },
              {
                label: t`Lowest ${name}`,
                show: { type: "min", columnName: name },
              },
            ] satisfies ShowOption[])
          : []),
      ];
    }),
    numberOnly
      ? undefined
      : { label: t`Every row, as a table`, show: { type: "every_row" } },
  ];
  return shows.filter(isDefined);
}

/** Chooses the rows or aggregate shown by the gadget query. */
export function DataQuestionShow({
  question,
  onChange,
  ...showOptions
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const shows = useShowOptions(showOptions);
  return (
    <Select
      label={t`Show`}
      data={shows.map(({ show, label }) => {
        return { value: _showKey(show), label };
      })}
      value={_showKey(question.show)}
      allowDeselect={false}
      onChange={(key) => {
        const selected = shows.find((item) => {
          return _showKey(item.show) === key;
        });
        if (selected) {
          onChange({
            ...(selected.show.type === "every_row"
              ? _withoutGrouping(question)
              : question),
            show: selected.show,
          });
        }
      }}
    />
  );
}
