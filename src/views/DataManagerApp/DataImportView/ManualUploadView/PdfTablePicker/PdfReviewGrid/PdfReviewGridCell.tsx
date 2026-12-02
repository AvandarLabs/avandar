import { useLingui } from "@lingui/react/macro";
import { Table, TextInput, Tooltip } from "@mantine/core";
import type { ReactNode } from "react";

type Props = {
  rowIndex: number;
  columnIndex: number;
  columnHeader: string | undefined;
  value: string;
  flagDetail: string | undefined;
  onChange: (value: string) => void;
  onFocus: () => void;
};

/** Editable table cell inside PdfReviewGrid with optional review tooltip. */
export function PdfReviewGridCell(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labels = {
    columnLabel: props.columnHeader ?? t`column ${props.columnIndex + 1}`,
  };
  const input = (
    <TextInput
      size="xs"
      variant="unstyled"
      aria-label={t`Row ${props.rowIndex + 1}, ${labels.columnLabel}`}
      value={props.value}
      error={Boolean(props.flagDetail)}
      onChange={(event) => {
        props.onChange(event.currentTarget.value);
      }}
      onFocus={props.onFocus}
    />
  );

  return (
    <Table.Td>
      {props.flagDetail ? (
        <Tooltip label={props.flagDetail} multiline w={260}>
          <div>{input}</div>
        </Tooltip>
      ) : (
        input
      )}
    </Table.Td>
  );
}
