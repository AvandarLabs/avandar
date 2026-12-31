import { useLingui } from "@lingui/react/macro";
import { TextInput } from "@mantine/core";
import { useDebouncedCallback } from "@mantine/hooks";
import { useState } from "react";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { ReactNode } from "react";

const TYPING_PAUSE_MS = 300;

/** One input for the text a value must contain, applied as typing stops. */
export function TextEditor({
  test,
  onChoose,
}: Readonly<{
  test: FilterTest | undefined;
  onChoose: (test: FilterTest | undefined) => void;
}>): ReactNode {
  const { t } = useLingui();
  const [text, setText] = useState(
    test && "contains" in test ? test.contains : "",
  );
  const apply = useDebouncedCallback(
    (contains: string) => {
      onChoose(contains.trim() ? { contains: contains.trim() } : undefined);
    },
    // Closing the popover must not lose what was just typed.
    { delay: TYPING_PAUSE_MS, flushOnUnmount: true },
  );
  return (
    <TextInput
      data-autofocus
      dir="auto"
      label={t`Contains`}
      value={text}
      onChange={(event) => {
        setText(event.currentTarget.value);
        apply(event.currentTarget.value);
      }}
    />
  );
}
