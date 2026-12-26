import { useLingui } from "@lingui/react/macro";
import { BiasNudgePanel } from "./BiasNudgePanel";
import { CleanPanel } from "./CleanPanel";
import { ConsentPiiPanel } from "./ConsentPiiPanel";
import type { ConsentModalMode } from "./ConsentModal";
import type { BiasHit } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type { PiiDetectionResult } from "@/components/privacy/privacy-helpers/detectPii/detectPii";

type Props = {
  mode: ConsentModalMode;
  pii?: PiiDetectionResult;
  bias?: BiasHit[];
  userText?: string;
  sampleValues?: readonly unknown[];
  previewValues: readonly unknown[];
  totalCount?: number;
  columnName?: string;
  piiAcknowledged: boolean;
  onPiiAcknowledgedChange: (checked: boolean) => void;
  confirmationPhrase: string;
  onConfirmationPhraseChange: (value: string) => void;
};

/** Selects and renders the active body panel for `ConsentModal`. */
export function ConsentModalPanel(props: Props): React.ReactNode {
  const { mode, pii, bias, previewValues, columnName } = props;
  const { t } = useLingui();

  if (mode === "clean") {
    return (
      <CleanPanel
        totalCount={props.totalCount}
        sampleValues={props.sampleValues}
        columnName={columnName}
        previewValues={previewValues}
      />
    );
  }
  if (mode === "bias_nudge" && bias && bias.length > 0) {
    return (
      <BiasNudgePanel
        bias={bias}
        userText={props.userText}
        alertTitle={t`Consider rephrasing`}
      />
    );
  }
  if (!pii) {
    return null;
  }
  return (
    <ConsentPiiPanel
      mode={mode}
      pii={pii}
      bias={bias}
      previewValues={previewValues}
      columnName={columnName}
      piiAcknowledged={props.piiAcknowledged}
      onPiiAcknowledgedChange={props.onPiiAcknowledgedChange}
      confirmationPhrase={props.confirmationPhrase}
      onConfirmationPhraseChange={props.onConfirmationPhraseChange}
    />
  );
}
