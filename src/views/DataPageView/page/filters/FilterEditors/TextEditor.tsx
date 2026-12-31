import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { useTypedDraft } from "./useTypedDraft";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ReactNode } from "react";

/** One input for the text a value must contain, applied as typing stops. */
export function TextEditor({
  test,
  onChoose,
}: Readonly<{
  test: FilterTest | undefined;
  onChoose: (test: FilterTest | undefined) => void;
}>): ReactNode {
  const { t } = useLingui();
  const { draft, type, finish } = useTypedDraft({
    value: test && "contains" in test ? test.contains : "",
    toValue: (text) => {
      return text.trim();
    },
    write: (contains) => {
      onChoose(contains ? { contains } : undefined);
    },
  });
  return (
    <TextInput
      data-autofocus
      dir="auto"
      label={t`Contains`}
      value={draft}
      onChange={(event) => {
        type(event.currentTarget.value);
      }}
      onBlur={finish}
    />
  );
}
