import { Select } from "@avandar/ui";
import { useLingui } from "@lingui/react/macro";
import { Box, Input, SegmentedControl, Stack } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import { useId } from "react";
import { AvaDataType } from "$/models/datasets/AvaDataType/AvaDataType";
import css from "./GadgetSetup.module.css";
import type { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import type { ReactNode } from "react";

type Column = { name: string; dataType: AvaDataType.T };
type Option<T extends string> = { value: T; label: string };

function ChoiceRow<T extends string>({ label, data, value, onChange }: Readonly<{
  label: string; data: Array<Option<T>>; value: T; onChange: (value: T) => void;
}>): ReactNode {
  const labelId = useId();
  const { ref, width } = useElementSize();
  const { ref: measure, width: naturalWidth } = useElementSize();
  const narrow = width > 0 && naturalWidth > Math.min(width, 308);
  return <Box ref={ref} pos="relative">
    <Box aria-hidden="true" ref={measure} className={css.choiceMeasure}>
      {data.map(option => <span key={option.value}>{option.label}</span>)}
    </Box>
    {narrow ? <Select label={label} value={value} data={data} allowDeselect={false} onChange={next => { if (next) onChange(next); }} /> :
      <Stack gap={2}><Input.Label id={labelId}>{label}</Input.Label>
        <SegmentedControl aria-labelledby={labelId} size="xs" value={value} data={data} onChange={next => {
          const option = data.find(item => item.value === next);
          if (option) onChange(option.value);
        }} /></Stack>}
  </Box>;
}

/** Edits a structured question in sentence order after its dataset is chosen. */
export function DataQuestionFields({ question, columns, onChange, numberOnly = false }: Readonly<{
  question: DataQuestion.T; columns: readonly Column[]; onChange: (next: DataQuestion.T) => void; numberOnly?: boolean;
}>): ReactNode {
  const { t } = useLingui();
  const numeric = columns.filter(column => AvaDataType.isNumeric(column.dataType));
  const text = columns.filter(column => AvaDataType.isText(column.dataType));
  const groupable = columns.filter(column => AvaDataType.isText(column.dataType) || column.dataType === "date" || column.dataType === "timestamp");
  const shows: Array<{ label: string; show: DataQuestion.T["show"] }> = [{ label: t`How many rows`, show: { type: "rows" } }];
  for (const { name } of numeric) {
    shows.push({ label: t`Total ${name}`, show: { type: "sum", columnName: name } }, { label: t`Average ${name}`, show: { type: "avg", columnName: name } });
    if (!numberOnly) shows.push({ label: t`Highest ${name}`, show: { type: "max", columnName: name } }, { label: t`Lowest ${name}`, show: { type: "min", columnName: name } });
  }
  if (!numberOnly) shows.push({ label: t`Every row, as a table`, show: { type: "every_row" } });
  const showKey = (show: DataQuestion.T["show"]): string => JSON.stringify([show.type, "columnName" in show ? show.columnName : null]);
  const { by, splitBy, order, ...base } = question;
  const groupOptions = groupable.map(column => ({ value: JSON.stringify(column.name), label: column.name }));
  return <Stack gap="xs">
    <Select label={t`Show`} data={shows.map(({ show, label }) => ({ value: showKey(show), label }))} value={showKey(question.show)} allowDeselect={false}
      onChange={key => { const selected = shows.find(item => showKey(item.show) === key);
        if (selected) onChange({ ...(selected.show.type === "every_row" ? base : question), show: selected.show });
      }} />
    {!numberOnly && question.show.type !== "every_row" ? <>
      <Select label={t`By`} value={by ? JSON.stringify(by.columnName) : "null"} allowDeselect={false} data={[{ value: "null", label: t`Nothing, one total` }, ...groupOptions]}
        onChange={key => {
          const column = groupable.find(item => JSON.stringify(item.name) === key);
          if (!column) { onChange(base); return; }
          const date = column.dataType === "date" || column.dataType === "timestamp";
          onChange({ ...base, by: date ? { columnName: column.name, every: "month" } : { columnName: column.name },
            ...(splitBy && splitBy !== column.name ? { splitBy } : {}), ...(!date && order ? { order } : {}) });
        }} />
      {by?.every ? <ChoiceRow<NonNullable<NonNullable<DataQuestion.T["by"]>["every"]>> label={t`Every`} value={by.every} data={[
        { value: "day", label: t`Day` }, { value: "week", label: t`Week` }, { value: "month", label: t`Month` },
        { value: "quarter", label: t`Quarter` }, { value: "year", label: t`Year` },
      ]} onChange={every => onChange({ ...question, by: { ...by, every } })} /> : null}
      <Select label={t`Split into colors by`} clearable value={splitBy ?? null} data={text.filter(column => column.name !== by?.columnName).map(column => column.name)}
        onChange={next => { const { splitBy: _previous, ...rest } = question; onChange(next ? { ...rest, splitBy: next } : rest); }} />
      {(by || splitBy) && !by?.every ? <ChoiceRow<NonNullable<DataQuestion.T["order"]>> label={t`Order`} value={order ?? "name"} data={[
        { value: "largest", label: t`Largest first` }, { value: "smallest", label: t`Smallest first` }, { value: "name", label: t`A to Z` },
      ]} onChange={next => onChange({ ...question, order: next })} /> : null}
    </> : null}
  </Stack>;
}
