import { Button, Stack, Text } from "@mantine/core";
import { notifications } from "@mantine/notifications";

const NOTIFICATION_ID = "offline-chat-fallback";

type OfferOutcome = "accepted" | "closed" | "cancelled";
type OfferCopy = {
  title: string;
  message: string;
  action: string;
};

let finishPendingOffer: ((outcome: OfferOutcome) => void) | undefined;

function _showOffer(
  options: Readonly<{
    copy: Readonly<OfferCopy>;
    finish: (outcome: OfferOutcome) => void;
  }>,
): void {
  const { copy, finish } = options;
  notifications.show({
    id: NOTIFICATION_ID,
    title: copy.title,
    message: (
      <Stack gap="xs" align="flex-start">
        <Text size="sm">{copy.message}</Text>
        <Button
          size="compact-sm"
          variant="light"
          onClick={() => {
            finish("accepted");
          }}
        >
          {copy.action}
        </Button>
      </Stack>
    ),
    autoClose: false,
    withCloseButton: true,
    onClose: () => {
      finish("closed");
    },
  });
}

/**
 * Asks the user whether to answer the failed chat turn with the offline
 * models. Resolves true when the user picks the action, false when they
 * close the notification or stop the turn. Stopping also dismisses the offer.
 */
export function offerOfflineChatFallback(
  options: Readonly<OfferCopy & { signal?: AbortSignal }>,
): Promise<boolean> {
  const { signal } = options;
  if (finishPendingOffer || signal?.aborted) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    const finish = (outcome: OfferOutcome): void => {
      if (finishPendingOffer !== finish) {
        return;
      }
      finishPendingOffer = undefined;
      signal?.removeEventListener("abort", onAbort);
      resolve(outcome === "accepted");
      if (outcome !== "closed") {
        notifications.hide(NOTIFICATION_ID);
      }
    };
    const onAbort = (): void => {
      finish("cancelled");
    };
    finishPendingOffer = finish;
    signal?.addEventListener("abort", onAbort, { once: true });
    _showOffer({ copy: options, finish });
  });
}
