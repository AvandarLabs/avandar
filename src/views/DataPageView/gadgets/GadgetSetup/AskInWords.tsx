import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Loader, Stack, Text, Textarea } from "@mantine/core";
import { useNetwork } from "@mantine/hooks";
import { useLayoutEffect, useRef, useState } from "react";
import { useCurrentWorkspace } from "@/hooks/workspaces/useCurrentWorkspace";
import { Logger } from "@/utils/Logger";
import { useNLPQuery } from "@/views/DataExplorerApp/QueryForm/useNLPQuery";
import type { Workspace } from "$/models/Workspace/Workspace";
import type { ReactNode } from "react";

type Props = {
  question?: string;
  onChange: (answer: { sql: string; question: string }) => void;
  errorMessage?: string;
};

function QuestionField({ workspaceId, question = "", onChange, errorMessage }: Readonly<Props & { workspaceId: Workspace.Id }>): ReactNode {
  const { t } = useLingui();
  const { online } = useNetwork();
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(question);
  const [error, setError] = useState(false);
  const [pending, setPending] = useState(false);
  const request = useRef<AbortController | undefined>(undefined);
  useLayoutEffect(() => () => request.current?.abort(), []);
  const [ask] = useNLPQuery({ workspaceId,
    onSuccess: (sql, { prompt, signal }) => {
      if (signal?.aborted) return;
      setPending(false);
      if (!sql?.trim()) {
        Logger.error(new Error("Question generation returned no SQL"), { devMsg: "Generating a gadget question failed" });
        setError(true);
        return;
      }
      setError(false);
      onChange({ sql, question: prompt });
    },
    onError: (cause, { signal }) => {
      if (signal?.aborted) return;
      Logger.error(cause, { devMsg: "Generating a gadget question failed" });
      setPending(false);
      setError(true);
    },
  });
  if (!online && !open) return null;
  return <Stack gap="xs">
    {online ? <Button variant="subtle" color="gray" aria-expanded={open} onClick={() => setOpen(!open)}><Trans>Ask in your own words</Trans></Button> : null}
    {open ? <>
      <Textarea label={t`Your question`} value={draft} readOnly={pending} onChange={event => { setDraft(event.currentTarget.value); setError(false); }} />
      {error ? <Text role="alert" size="sm">{errorMessage ?? t`We couldn't turn this into a chart. Try other words, or choose data instead.`}</Text> : null}
      {pending ? <Button variant="default" leftSection={<Loader size="xs" />} onClick={() => { request.current?.abort(); setPending(false); }}><Trans>Stop</Trans></Button> :
        <Button variant="default" disabled={!online || !draft.trim()} onClick={() => {
          const controller = new AbortController();
          request.current = controller;
          setPending(true);
          setError(false);
          ask({ prompt: draft, signal: controller.signal });
        }}><Trans>Ask</Trans></Button>}
    </> : null}
  </Stack>;
}

/** Lets an author ask a question, cancel it, or correct and retry it inline. */
export function AskInWords(props: Readonly<Props>): ReactNode {
  const { id: workspaceId } = useCurrentWorkspace();
  return <QuestionField key={workspaceId} workspaceId={workspaceId} {...props} />;
}
