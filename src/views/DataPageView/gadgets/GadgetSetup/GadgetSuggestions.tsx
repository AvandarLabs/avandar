import { useLingui } from "@lingui/react/macro";
import { Button, Group } from "@mantine/core";
import { DataQuestion } from "$/models/DataPage/gadgets/DataQuestion/DataQuestion";
import { describeDataQuestion } from "./describeDataQuestion";
import css from "./GadgetSetup.module.css";
import type { ReactNode } from "react";

/** Offers suggested questions in chart and number setup cards. */
export function GadgetSuggestions({
  suggestions,
  onSelect,
  onAdded,
}: Readonly<{
  suggestions: readonly DataQuestion.T[];
  onSelect: (question: DataQuestion.T) => void;
  onAdded?: (announcement: string) => void;
}>): ReactNode {
  const { t } = useLingui();
  return suggestions.length ? (
    <Group gap="xs" role="group" aria-label={t`Suggested answers`}>
      {suggestions.map((question) => {
        const label = describeDataQuestion(question);
        return (
          <Button
            variant="default"
            size="compact-sm"
            className={css.wrapButton}
            key={DataQuestion.toSql(question)}
            onClick={() => {
              onSelect(question);
              onAdded?.(t`${label} added`);
            }}
          >
            {label}
          </Button>
        );
      })}
    </Group>
  ) : null;
}
