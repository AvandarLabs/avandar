import { useLingui } from "@lingui/react/macro";
import { CompositePanel } from "./CompositePanel";
import { MEDICAL_CONFIRMATION_PHRASE } from "./ConsentModal";
import { MedicalStrictPanel } from "./MedicalStrictPanel";
import { PiiWarningPanel } from "./PiiWarningPanel";
import type { ConsentModalMode } from "./ConsentModal";
import type { BiasHit } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type { PiiDetectionResult } from "@/components/privacy/privacy-helpers/detectPii/detectPii";

type Props = {
  mode: ConsentModalMode;
  pii: PiiDetectionResult;
  bias?: BiasHit[];
  previewValues: readonly unknown[];
  columnName?: string;
  piiAcknowledged: boolean;
  onPiiAcknowledgedChange: (checked: boolean) => void;
  confirmationPhrase: string;
  onConfirmationPhraseChange: (value: string) => void;
};

/** Renders the PII, medical-strict, or composite warning body panel. */
export function ConsentPiiPanel(props: Props): React.ReactNode {
  const { mode, pii, bias } = props;
  const { t } = useLingui();
  const acknowledgeLabel = t`I understand this data will be sent to the AI provider`;
  const shared = {
    pii,
    columnName: props.columnName,
    previewValues: props.previewValues,
    piiAcknowledged: props.piiAcknowledged,
    onPiiAcknowledgedChange: props.onPiiAcknowledgedChange,
  };

  if (mode === "pii_warning") {
    return (
      <PiiWarningPanel
        {...shared}
        alertTitle={t`Personal data detected`}
        acknowledgeLabel={acknowledgeLabel}
      />
    );
  }
  if (mode === "medical_strict") {
    return (
      <MedicalStrictPanel
        {...shared}
        confirmationTarget={MEDICAL_CONFIRMATION_PHRASE}
        confirmationPhrase={props.confirmationPhrase}
        onConfirmationPhraseChange={props.onConfirmationPhraseChange}
        alertTitle={t`Health information detected`}
        phraseAriaLabel={t`Type the confirmation phrase`}
        acknowledgeLabel={t`I have legal authority to share this data with the AI provider`}
      />
    );
  }
  if (mode === "composite" && bias && bias.length > 0) {
    return (
      <CompositePanel
        {...shared}
        bias={bias}
        alertTitle={t`Personal data + biased framing detected`}
        acknowledgeLabel={acknowledgeLabel}
      />
    );
  }
  return null;
}
