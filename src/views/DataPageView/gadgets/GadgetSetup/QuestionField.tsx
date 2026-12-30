import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { useNetwork } from "@mantine/hooks";
import { useLayoutEffect, useState } from "react";
import { Logger } from "@/utils/Logger";
import { useNLPQuery } from "@/views/DataExplorerApp/QueryForm/useNLPQuery";
import { QuestionInputForm } from "./QuestionInputForm";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type QuestionFieldProps = {
  workspaceId: Workspace.Id;
  question?: string;
  onChange: (answer: { sql: string; question: string }) => void;
  errorMessage?: string;
};

function useAbortableQuestionRequest() {
  const [request] = useState<{ controller?: AbortController }>({});
  useLayoutEffect(() => {
    return () => {
      return request.controller?.abort();
    };
  }, [request]);
  return request;
}

function useQuestionRequest(props: QuestionFieldProps) {
  const { workspaceId, question = "", onChange } = props;
  const [draft, setDraft] = useState(question);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const request = useAbortableQuestionRequest();
  const failRequest = (cause: unknown): void => {
    Logger.error(cause, { devMsg: "Generating a gadget question failed" });
    setPending(false);
    setError(true);
  };
  const [ask] = useNLPQuery({
    workspaceId,
    onSuccess: (sql, { prompt, signal }) => {
      if (signal?.aborted) {
        return;
      }
      setPending(false);
      if (!sql?.trim()) {
        failRequest(new Error("Question generation returned no SQL"));
        return;
      }
      setError(false);
      onChange({ sql, question: prompt });
    },
    onError: (cause, { signal }) => {
      if (signal?.aborted) {
        return;
      }
      failRequest(cause);
    },
  });
  return {
    draft,
    setDraft,
    error,
    setError,
    pending,
    setPending,
    request,
    ask,
  };
}

/** Edits and submits the prompt in AskInWords. */
export function QuestionField({
  errorMessage,
  ...requestProps
}: Readonly<QuestionFieldProps>): ReactNode {
  const { online } = useNetwork();
  const [open, setOpen] = useState(false);
  const controls = useQuestionRequest(requestProps);
  if (!online && !open) {
    return null;
  }
  return (
    <Stack gap="xs">
      {online ? (
        <Button
          variant="subtle"
          color="gray"
          aria-expanded={open}
          onClick={() => {
            setOpen(!open);
          }}
        >
          <Trans>Ask in your own words</Trans>
        </Button>
      ) : null}
      {open ? (
        <QuestionInputForm
          {...controls}
          online={online}
          errorMessage={errorMessage}
        />
      ) : null}
    </Stack>
  );
}
