import { Trans, useLingui } from "@lingui/react/macro";
import { SegmentedControl, Stack, Text } from "@mantine/core";
import { useId } from "react";
import type { DataDictionaryCodeList } from "$/models/dataDictionaries/DataDictionaryCodeList/DataDictionaryCodeList";
import type { TranslationChange } from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/TranslateCodesControl";
import type { ReactNode } from "react";

type Props = {
  codeListId: DataDictionaryCodeList.Id;
  holdsLabels: boolean;
  onChange: (change: TranslationChange) => void;
};

/** Segmented control choosing whether a source column holds codes or labels. */
export function TranslateHoldsControl(props: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labelId = useId();
  return (
    <Stack gap={6}>
      <Text id={labelId} size="xs" fw={600} c="dimmed">
        <Trans>The column holds</Trans>
      </Text>
      <SegmentedControl
        fullWidth
        size="xs"
        aria-labelledby={labelId}
        value={props.holdsLabels ? "labels" : "codes"}
        data={[
          { value: "codes", label: t`Source values` },
          { value: "labels", label: t`Target values` },
        ]}
        onChange={(value) => {
          props.onChange({
            codeListId: props.codeListId,
            holdsLabels: value === "labels",
          });
        }}
      />
    </Stack>
  );
}
