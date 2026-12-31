import { useLingui } from "@lingui/react/macro";
import { Stack, TextInput } from "@mantine/core";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ReactNode } from "react";

/** The first and last day to keep. Either may be left empty. */
export function DateRangeEditor({
  test,
  onChoose,
}: Readonly<{
  test: FilterTest | undefined;
  onChoose: (test: FilterTest | undefined) => void;
}>): ReactNode {
  const { t } = useLingui();
  const range = test && ("from" in test || "to" in test) ? test : {};
  const choose = (end: "from" | "to", day: string) => {
    const next = { ...range, [end]: day || undefined };
    onChoose(next.from || next.to ? next : undefined);
  };
  return (
    <Stack gap="xs">
      <TextInput
        data-autofocus
        type="date"
        label={t`From`}
        value={range.from ?? ""}
        onChange={(event) => {
          choose("from", event.currentTarget.value);
        }}
      />
      <TextInput
        type="date"
        label={t`Until`}
        value={range.to ?? ""}
        onChange={(event) => {
          choose("to", event.currentTarget.value);
        }}
      />
    </Stack>
  );
}
