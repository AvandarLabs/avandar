import { useLingui } from "@lingui/react/macro";
import { Stack, TextInput } from "@mantine/core";
import { useTypedDraft } from "./useTypedDraft";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ReactNode } from "react";

/** Undefined while a year of either day is half typed. */
function _toWholeDays(days: string): string | undefined {
  // A year being typed reads 0002, then 0020, until its last digit.
  const isHalfTyped = days.split("/").some((day) => {
    return day.startsWith("0");
  });
  return isHalfTyped ? undefined : days;
}

/** What two days keep, or undefined when both are empty. */
function _toTest(days: string): FilterTest | undefined {
  const [from, to] = days.split("/");
  return from || to
    ? { from: from || undefined, to: to || undefined }
    : undefined;
}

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
  // Both ends are one draft, so that writing one never loses the other.
  const { draft, type, finish } = useTypedDraft({
    value: `${range.from ?? ""}/${range.to ?? ""}`,
    toValue: _toWholeDays,
    write: (days) => {
      onChoose(_toTest(days));
    },
  });
  const [from = "", to = ""] = draft.split("/");
  return (
    <Stack gap="xs">
      <TextInput
        data-autofocus
        type="date"
        label={t`From`}
        value={from}
        onChange={(event) => {
          type(`${event.currentTarget.value}/${to}`);
        }}
        onBlur={finish}
      />
      <TextInput
        type="date"
        label={t`Until`}
        value={to}
        onChange={(event) => {
          type(`${from}/${event.currentTarget.value}`);
        }}
        onBlur={finish}
      />
    </Stack>
  );
}
