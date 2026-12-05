import { Trans } from "@lingui/react/macro";
import { Stack, Text, UnstyledButton } from "@mantine/core";
import { IconArrowUpRight } from "@tabler/icons-react";
import css from "@/components/ChatPanel/ChatEmptyState/ChatEmptyState.module.css";
import type { ReactNode } from "react";

type Props = {
  suggestions: readonly string[];
  onSelectPrompt: (prompt: string) => void;
};

/** Starter prompt list shown beneath the empty-state heading. */
export function ChatEmptyStateSuggestions({
  suggestions,
  onSelectPrompt,
}: Readonly<Props>): ReactNode {
  if (suggestions.length === 0) {
    return null;
  }

  return (
    <Stack gap="xxs">
      <Text size="xs" c="neutral.6" fw={500}>
        <Trans>Try asking</Trans>
      </Text>
      <ul className={css.suggestionList}>
        {suggestions.map((prompt) => {
          return (
            <li key={prompt}>
              <UnstyledButton
                className={css.suggestionButton}
                onClick={() => {
                  onSelectPrompt(prompt);
                }}
              >
                <Text span size="sm" c="neutral.8" lh={1.45} lineClamp={2}>
                  {prompt}
                </Text>
                <IconArrowUpRight
                  size={14}
                  aria-hidden
                  className={css.suggestionButtonIcon}
                />
              </UnstyledButton>
            </li>
          );
        })}
      </ul>
    </Stack>
  );
}
