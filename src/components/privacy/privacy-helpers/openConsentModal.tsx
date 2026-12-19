import { modals } from "@mantine/modals";
import { ConsentModal } from "@/components/privacy/ConsentModal/ConsentModal";
import type {
  ConsentDecision,
  ConsentModalMode,
} from "@/components/privacy/ConsentModal/ConsentModal";
import type { BiasHit } from "@/components/privacy/privacy-helpers/detectBias/detectBias";
import type { PiiDetectionResult } from "@/components/privacy/privacy-helpers/detectPii/detectPii";

/** Arguments from `decideIfDataCanCrossBoundary` to open `ConsentModal`. */
export type OpenConsentModalArgs = {
  mode: ConsentModalMode;
  title: string;
  pii: PiiDetectionResult;
  biasHits: BiasHit[];
  userText: string | undefined;
  sampleValues: readonly unknown[] | undefined;
  totalCount: number | undefined;
  columnName: string | undefined;
  signal: AbortSignal | undefined;
  onDecision?: (decision: ConsentDecision) => void;
};

/**
 * Opens `ConsentModal` through Mantine's modal manager and resolves once with
 * the winning decision, closing on `signal` abort and invoking `onDecision`
 * synchronously on settlement. Called only by `decideIfDataCanCrossBoundary`.
 */
export function openConsentModal(
  args: OpenConsentModalArgs,
): Promise<ConsentDecision> {
  const { signal, title } = args;
  if (signal?.aborted) {
    args.onDecision?.({ action: "cancel" });
    return Promise.resolve({ action: "cancel" });
  }
  return new Promise((resolve) => {
    let settled = false;
    const settle = (decision: ConsentDecision): void => {
      if (settled) {
        return;
      }
      settled = true;
      signal?.removeEventListener("abort", cancel);
      args.onDecision?.(decision);
      modals.close(modalId);
      resolve(decision);
    };
    const cancel = (): void => {
      settle({ action: "cancel" });
    };
    const modalId = modals.open({
      title,
      size: "md",
      onClose: cancel,
      children: (
        <ConsentModal
          mode={args.mode}
          title={title}
          pii={args.pii}
          bias={args.biasHits}
          userText={args.userText}
          sampleValues={args.sampleValues}
          totalCount={args.totalCount}
          columnName={args.columnName}
          onClose={settle}
        />
      ),
    });
    signal?.addEventListener("abort", cancel, { once: true });
  });
}
