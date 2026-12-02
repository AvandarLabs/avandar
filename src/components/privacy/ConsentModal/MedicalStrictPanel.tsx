import { Trans } from "@lingui/react/macro";
import { Alert, Checkbox, Code, Stack, Text, TextInput } from "@mantine/core";
import { IconHeartbeat } from "@tabler/icons-react";
import { ColumnNameHint } from "./ColumnNameHint";
import { PiiHitBadges } from "./PiiHitBadges";
import { RowValueList } from "./RowValueList";
import type { PiiDetectionResult } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import type { ChangeEvent } from "react";

type Props = {
  /** PII findings driving the health-data warning. */
  pii: PiiDetectionResult;
  /** Source column name, if relevant. */
  columnName?: string;
  /** Capped preview slice of the values to show. */
  previewValues: readonly unknown[];
  /** The exact phrase the user must type to enable Send. */
  confirmationTarget: string;
  /** Current value of the confirmation-phrase input. */
  confirmationPhrase: string;
  /** Called when the confirmation-phrase input changes. */
  onConfirmationPhraseChange: (value: string) => void;
  /** Whether the acknowledgement checkbox is checked. */
  piiAcknowledged: boolean;
  /** Called when the acknowledgement checkbox toggles. */
  onPiiAcknowledgedChange: (checked: boolean) => void;
  /** Pre-translated Alert title. */
  alertTitle: string;
  /** Pre-translated aria-label for the confirmation input. */
  phraseAriaLabel: string;
  /** Pre-translated acknowledgement checkbox label. */
  acknowledgeLabel: string;
};

function _onInputValue(
  callback: (value: string) => void,
): (event: ChangeEvent<HTMLInputElement>) => void {
  return (event) => {
    callback(event.currentTarget.value);
  };
}

function _onCheckboxValue(
  callback: (checked: boolean) => void,
): (event: ChangeEvent<HTMLInputElement>) => void {
  return (event) => {
    callback(event.currentTarget.checked);
  };
}

const ALERT_ICON = <IconHeartbeat size={18} />;

/**
 * Renders the consent modal content for medical-data findings.
 * Returns the strict confirmation panel with acknowledgement controls.
 */
export function MedicalStrictPanel({
  confirmationTarget,
  ...props
}: Props): React.ReactNode {
  return (
    <>
      <Alert color="red" icon={ALERT_ICON} title={props.alertTitle}>
        <Text size="sm">
          <Trans>
            This data appears to contain health or patient information. Sending
            it to an AI provider may have legal and ethical implications (HIPAA,
            GDPR, etc.).
          </Trans>
        </Text>
      </Alert>
      <ColumnNameHint columnName={props.columnName} />
      <PiiHitBadges
        label={<Trans>Detected:</Trans>}
        hits={props.pii.hits}
        color="red"
      />
      <RowValueList values={props.previewValues} />
      <Stack gap={4}>
        <Text size="sm" fw={500}>
          <Trans>
            To confirm, type <Code>{confirmationTarget}</Code> below:
          </Trans>
        </Text>
        <TextInput
          value={props.confirmationPhrase}
          onChange={_onInputValue(props.onConfirmationPhraseChange)}
          placeholder={confirmationTarget}
          autoComplete="off"
          aria-label={props.phraseAriaLabel}
        />
      </Stack>
      <Checkbox
        label={props.acknowledgeLabel}
        checked={props.piiAcknowledged}
        onChange={_onCheckboxValue(props.onPiiAcknowledgedChange)}
      />
    </>
  );
}
