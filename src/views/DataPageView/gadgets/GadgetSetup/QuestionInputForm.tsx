import { useLingui } from "@lingui/react/macro";
import { Text, Textarea } from "@mantine/core";
import { QuestionSubmitButton } from "./QuestionSubmitButton";
import type { ReactNode } from "react";

type QuestionInputFormProps = Readonly<{
  draft: string;
  setDraft: (draft: string) => void;
  error: boolean;
  setError: (error: boolean) => void;
  pending: boolean;
  setPending: (pending: boolean) => void;
  request: { controller?: AbortController };
  ask: (options: { prompt: string; signal: AbortSignal }) => void;
  online: boolean;
  errorMessage?: string;
}>;

/** Shows the editable prompt and question service errors. */
export function QuestionInputForm(props: QuestionInputFormProps): ReactNode {
  const { t } = useLingui();
  const {
    draft,
    setDraft,
    error,
    setError,
    pending,
    setPending,
    request,
    ask,
    online,
    errorMessage,
  } = props;
  return (
    <>
      <Textarea
        label={t`Your question`}
        value={draft}
        readOnly={pending}
        onChange={(event) => {
          setDraft(event.currentTarget.value);
          setError(false);
        }}
      />
      {error ? (
        <Text role="alert" size="sm">
          {errorMessage ??
            t`We couldn't turn this into a chart. Try other words, or choose data instead.`}
        </Text>
      ) : null}
      <QuestionSubmitButton
        {...{ pending, online, draft, request, setPending, setError, ask }}
      />
    </>
  );
}
