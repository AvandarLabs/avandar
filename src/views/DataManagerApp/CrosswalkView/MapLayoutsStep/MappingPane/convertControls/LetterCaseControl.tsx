import { useLingui } from "@lingui/react/macro";
import { SegmentedControl, Stack, Text } from "@mantine/core";
import { useId } from "react";
import type { CrosswalkMapping } from "$/models/crosswalks/CrosswalkMapping/CrosswalkMapping";
import type { ReactNode } from "react";

const LETTER_CASES = ["keep", "lower", "upper"] as const;

type Props = {
  letterCase: (typeof LETTER_CASES)[number];
  onChange: (convert: CrosswalkMapping.Convert | undefined) => void;
};

/** Segmented control choosing how letter case is handled when trimming text. */
export function LetterCaseControl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labelId = useId();
  const labels = {
    keep: t`Keep case`,
    lower: t`lowercase`,
    upper: t`UPPERCASE`,
  };
  return (
    <Stack gap={6}>
      <Text id={labelId} size="xs" fw={600} c="dimmed">
        {t`Letter case`}
      </Text>
      <SegmentedControl
        fullWidth
        size="xs"
        aria-labelledby={labelId}
        value={props.letterCase}
        data={LETTER_CASES.map((value) => {
          return { value, label: labels[value] };
        })}
        onChange={(value) => {
          const letterCase = LETTER_CASES.find((candidate) => {
            return candidate === value;
          });
          if (letterCase) {
            props.onChange({ kind: "trim_and_fix_case", letterCase });
          }
        }}
      />
    </Stack>
  );
}
