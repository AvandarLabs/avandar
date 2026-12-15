import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Group, Stack, Textarea } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent, RefObject } from "react";

type Props = {
  placeholder: string | undefined;
  onSubmit: (text: string) => void;
};

function _onTextareaEnter(
  event: KeyboardEvent<HTMLTextAreaElement>,
  onSubmitAnswer: () => void,
): void {
  if (
    !event.nativeEvent.isComposing &&
    event.key === "Enter" &&
    !event.shiftKey
  ) {
    event.preventDefault();
    onSubmitAnswer();
  }
}

type UseFreeTextAnswerResult = {
  value: string;
  setValue: (value: string) => void;
  reference: RefObject<HTMLTextAreaElement | null>;
  onSubmitAnswer: () => void;
};

function useFreeTextAnswer(
  onSubmit: (text: string) => void,
): UseFreeTextAnswerResult {
  const [value, setValue] = useState("");
  const reference = useRef<HTMLTextAreaElement>(null);

  useEffect(function focusAnswerInput() {
    reference.current?.focus();
  }, []);

  const onSubmitAnswer = (): void => {
    const trimmedAnswer = value.trim();
    if (trimmedAnswer) {
      onSubmit(trimmedAnswer);
    }
  };

  return { value, setValue, reference, onSubmitAnswer };
}

/** Collects a free-form answer for a clarification request. */
export function FreeTextBody({
  placeholder,
  onSubmit,
}: Readonly<Props>): React.ReactNode {
  const { value, setValue, reference, onSubmitAnswer } =
    useFreeTextAnswer(onSubmit);
  const { t } = useLingui();

  return (
    <Stack gap="xs">
      <Textarea
        ref={reference}
        placeholder={placeholder ?? t`Type your answer...`}
        autosize
        minRows={1}
        maxRows={4}
        aria-label={t`Clarification answer`}
        value={value}
        onChange={(event) => {
          setValue(event.currentTarget.value);
        }}
        onKeyDown={(event) => {
          _onTextareaEnter(event, onSubmitAnswer);
        }}
      />
      <Group
        justify="flex-end"
        gap="xs"
        bg="blue.0"
        bottom={0}
        pos="sticky"
        pt="xs"
      >
        <Button
          size="xs"
          onClick={onSubmitAnswer}
          disabled={value.trim().length === 0}
        >
          <Trans>Send answer</Trans>
        </Button>
      </Group>
    </Stack>
  );
}
