import { i18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { modals } from "@mantine/modals";
import { uuid } from "$/lib/uuid";
import { ColumnSharingPrompt } from "@/components/privacy/ColumnSharingPrompt/ColumnSharingPrompt";
import type { ColumnSharingAnswer } from "@/components/privacy/ColumnSharingPrompt/ColumnSharingPrompt";
import type { ColumnLabelList } from "@/lib/agent/dataAgent/columnLabels/ColumnLabelList";

/**
 * Opens the sharing prompt and resolves once with the person's answer.
 * Closing it any other way counts as a refusal. When `signal` aborts, the
 * prompt closes and the result is `stopped`, which is not an answer: the
 * run ended before the person decided. Called by `approveColumnLabels`.
 */
export function openColumnSharingPrompt(
  options: Readonly<{
    datasetName: string;
    lists: readonly ColumnLabelList[];
    signal: AbortSignal | undefined;
  }>,
): Promise<ColumnSharingAnswer | { kind: "stopped" }> {
  const { datasetName, lists, signal } = options;
  if (signal?.aborted) {
    return Promise.resolve({ kind: "stopped" });
  }
  return new Promise((resolve) => {
    let isSettled = false;
    const settle = (
      answer: ColumnSharingAnswer | { kind: "stopped" },
    ): void => {
      if (isSettled) {
        return;
      }
      isSettled = true;
      signal?.removeEventListener("abort", onAbort);
      modals.close(modalId);
      resolve(answer);
    };
    const onAbort = (): void => {
      settle({ kind: "stopped" });
    };
    const modalId = modals.open({
      title: i18n._(msg`Share these values with the AI?`),
      size: "md",
      onClose: () => {
        settle({ kind: "refused" });
      },
      // Mantine retains the closing body, so a new opening needs fresh state.
      children: (
        <ColumnSharingPrompt
          key={uuid()}
          datasetName={datasetName}
          lists={lists}
          onAnswer={settle}
        />
      ),
    });
    signal?.addEventListener("abort", onAbort, { once: true });
  });
}
