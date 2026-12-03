import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { useId } from "react";
import { ModeButton } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/ModeButton";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { ConversionCopy } from "@/views/DataManagerApp/ApplyDictionariesView/MatchColumnsStep/useConversionCopy";
import type { ReactNode } from "react";

type Props = {
  mode: DictionaryBinding.Mode;
  copy: ConversionCopy;
  onChange: (mode: DictionaryBinding.Mode) => void;
};

/**
 * How to apply the dictionary to the selected column: Apply conversions or
 * Attach as reference only, each with its tooltip, then what the
 * choice does to the data.
 */
export function ModeSwitch({
  mode,
  copy,
  onChange,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const labelId = useId();
  return (
    <Stack gap={6}>
      <Text id={labelId} size="xs" fw={600} c="dimmed">
        <Trans>How to apply the dictionary</Trans>
      </Text>
      <Button.Group orientation="vertical" aria-labelledby={labelId}>
        <ModeButton
          label={t`Apply conversions`}
          tooltip={copy.convertUnavailable ?? copy.convertTooltip}
          isSelected={mode === "convert"}
          isLocked={copy.convertUnavailable !== undefined && mode !== "convert"}
          onSelect={() => {
            onChange("convert");
          }}
        />
        <ModeButton
          label={t`Attach as reference only`}
          tooltip={copy.referenceTooltip}
          isSelected={mode === "reference"}
          isLocked={false}
          onSelect={() => {
            onChange("reference");
          }}
        />
      </Button.Group>
      <Text size="xs" c="dimmed">
        {mode === "convert"
          ? copy.convertExplanation
          : copy.referenceExplanation}
      </Text>
    </Stack>
  );
}
