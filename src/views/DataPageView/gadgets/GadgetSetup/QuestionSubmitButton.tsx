import { Trans } from "@lingui/react/macro";
import { Button, Loader } from "@mantine/core";
import type { ReactNode } from "react";

type QuestionSubmitButtonProps = Readonly<{
  pending: boolean;
  online: boolean;
  draft: string;
  request: { controller?: AbortController };
  setPending: (pending: boolean) => void;
  setError: (error: boolean) => void;
  ask: (options: { prompt: string; signal: AbortSignal }) => void;
}>;

/** Starts a question request or cancels the request currently in progress. */
export function QuestionSubmitButton(
  props: QuestionSubmitButtonProps,
): ReactNode {
  const { pending, online, draft, request, setPending, setError, ask } = props;
  return pending ? (
    <Button
      variant="default"
      leftSection={<Loader size="xs" />}
      onClick={() => {
        request.controller?.abort();
        setPending(false);
      }}
    >
      <Trans>Stop</Trans>
    </Button>
  ) : (
    <Button
      variant="default"
      disabled={!online || !draft.trim()}
      onClick={() => {
        const controller = new AbortController();
        request.controller = controller;
        setPending(true);
        setError(false);
        ask({ prompt: draft, signal: controller.signal });
      }}
    >
      <Trans>Ask</Trans>
    </Button>
  );
}
