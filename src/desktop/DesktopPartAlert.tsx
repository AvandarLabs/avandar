import { msg } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { DesktopAlertCard } from "./DesktopAlertCard";
import { getDefaultDiagnosticCodeFromPart } from "./hostEventReconciler";
import type { DesktopDiagnosticCode } from "./hostEventReconciler";
import type { Part } from "$/platform/ipc/contracts/HostContracts";
import type { MessageDescriptor } from "@lingui/core";
import type { ReactNode } from "react";

type PartFailureCopy = {
  title: MessageDescriptor;
  description: MessageDescriptor;
};

type Props = {
  part: Part;
  diagnosticCode?: DesktopDiagnosticCode;
  isRetrying: boolean;
  onRetry: (part: Part) => void;
};

const PART_FAILURE_COPY: Record<Part, PartFailureCopy> = {
  session: {
    title: msg`Account session could not start`,
    description: msg`Avandar could not prepare your desktop account session. Retry to start it again.`,
  },
  database: {
    title: msg`Local storage could not start`,
    description: msg`Avandar could not open the local desktop database. Retry to open it again.`,
  },
  query: {
    title: msg`Local query engine could not start`,
    description: msg`Avandar could not start the local desktop query engine. Retry to start it again.`,
  },
};

/**
 * Displays an independent recovery alert for one failed native desktop part,
 * showing a safe diagnostic code and a Retry action scoped to that part only.
 *
 * Rendered by `DesktopStart` once per failing subsystem.
 */
export function DesktopPartAlert({
  part,
  diagnosticCode,
  isRetrying,
  onRetry,
}: Props): ReactNode {
  const { i18n } = useLingui();
  const copy = PART_FAILURE_COPY[part];
  const onRetryClick = () => {
    onRetry(part);
  };

  return (
    <DesktopAlertCard
      title={i18n._(copy.title)}
      description={i18n._(copy.description)}
      diagnosticCode={diagnosticCode ?? getDefaultDiagnosticCodeFromPart(part)}
      isRetrying={isRetrying}
      onRetry={onRetryClick}
    />
  );
}
