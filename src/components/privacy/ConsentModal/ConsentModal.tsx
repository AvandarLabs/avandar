import { useLingui } from "@lingui/react/macro";
import { Stack } from "@mantine/core";
import { useState } from "react";
import { ConsentActions } from "./ConsentActions";
import { ConsentModalPanel } from "./ConsentModalPanel";
import type { BiasHit } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type { PiiDetectionResult } from "@/components/privacy/privacy-helpers/detectPii/detectPii";

/** Consent modal state selected by the privacy boundary. */
export type ConsentModalMode =
  | "clean"
  | "pii_warning"
  | "bias_nudge"
  | "composite"
  | "medical_strict";

/** Phrase users must type to confirm health-data sends. */
export const MEDICAL_CONFIRMATION_PHRASE = "SEND HEALTH DATA";

/** Public type for consent decision. */
export type ConsentDecision =
  | { action: "send"; useSuggestion?: boolean }
  | { action: "cancel" };

type Props = {
  mode: ConsentModalMode;
  /** Short title for the modal header. */
  title: string;
  /** PII findings, populated for `pii_warning` mode. */
  pii?: PiiDetectionResult;
  /** Bias findings, populated for `bias_nudge` mode. */
  bias?: BiasHit[];
  /** What the user wrote. Shown in bias-nudge mode. */
  userText?: string;
  /** Sample of the values that will leave the browser. Capped to ~6. */
  sampleValues?: readonly unknown[];
  /** Total count being sent (sampleValues may be a subset). */
  totalCount?: number;
  /** Source column name, if relevant. */
  columnName?: string;
  onClose: (decision: ConsentDecision) => void;
};

const MAX_PREVIEW_VALUES = 6;

/**
 * Consent gate shown before row-level data leaves the browser for the LLM.
 * This component owns all interaction state (PII acknowledgement, the
 * medical confirmation phrase) and the per-mode send gating, then delegates
 * each mode's presentation to a dedicated panel plus the shared action bar.
 */
export function ConsentModal(props: Props): React.ReactNode {
  const { mode, sampleValues, bias, onClose } = props;
  const { t } = useLingui();
  const [piiAcknowledged, setPiiAcknowledged] = useState(false);
  const [confirmationPhrase, setConfirmationPhrase] = useState("");
  const previewValues = sampleValues
    ? sampleValues.slice(0, MAX_PREVIEW_VALUES)
    : [];
  const medicalPhraseOk =
    confirmationPhrase.trim().toUpperCase() === MEDICAL_CONFIRMATION_PHRASE;
  // Send button is disabled until all gates pass for the current mode.
  const sendDisabled =
    (mode === "pii_warning" && !piiAcknowledged) ||
    (mode === "composite" && !piiAcknowledged) ||
    (mode === "medical_strict" && (!piiAcknowledged || !medicalPhraseOk));

  return (
    <Stack gap="md">
      <ConsentModalPanel
        mode={mode}
        pii={props.pii}
        bias={bias}
        userText={props.userText}
        sampleValues={sampleValues}
        previewValues={previewValues}
        totalCount={props.totalCount}
        columnName={props.columnName}
        piiAcknowledged={piiAcknowledged}
        onPiiAcknowledgedChange={setPiiAcknowledged}
        confirmationPhrase={confirmationPhrase}
        onConfirmationPhraseChange={setConfirmationPhrase}
      />
      <ConsentActions
        mode={mode}
        bias={bias}
        piiAcknowledged={piiAcknowledged}
        sendDisabled={sendDisabled}
        sendButtonLabel={mode === "bias_nudge" ? t`Continue as-is` : t`Send`}
        onClose={onClose}
      />
    </Stack>
  );
}
