import { plural } from "@lingui/core/macro";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { describeFilterSentence } from "@/views/DataPageView/page/filters/describeFilterSentence/describeFilterSentence";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";

/** The last thing done to the filters, which is what is said aloud. */
type Spoken =
  | {
      kind: "choice";
      filterId: string;
      label: string;
      test: FilterTest | undefined;
      count: number;
    }
  | { kind: "reset"; label: "clear" | "reset"; isSettled: boolean };

/**
 * What a filter bar says aloud after a choice: once, however many blocks there
 * are. A choice changed from outside, for example by an undo, is said as it now
 * is.
 */
export function useAnnouncement({
  filters,
  choices,
  countUnfollowed,
}: Readonly<{
  filters: readonly DataPageDocument.Filter[];
  choices: FilterChoices;
  /** How many blocks could not follow one filter. */
  countUnfollowed: (choices: FilterChoices, filterId: string) => number;
}>): {
  announcement: string;
  announceChoice: (
    filter: Readonly<DataPageDocument.Filter>,
    test: FilterTest | undefined,
  ) => void;
  announceReset: (label: "clear" | "reset") => void;
} {
  const { t, i18n } = useLingui();
  const [spoken, setSpoken] = useState<Spoken>();
  const choicesKey = JSON.stringify(choices);
  const [heardKey, setHeardKey] = useState(choicesKey);
  const makeChoice = (
    { id, label }: Readonly<{ id: string; label: string }>,
    test: FilterTest | undefined,
    next: FilterChoices,
  ): Spoken => {
    const count = test ? countUnfollowed(next, id) : 0;
    return { kind: "choice", filterId: id, label, test, count };
  };

  if (choicesKey !== heardKey) {
    setHeardKey(choicesKey);
    if (spoken?.kind === "reset") {
      // The first change is the reset itself. Any later one undoes it.
      setSpoken(
        spoken.isSettled ? undefined : { ...spoken, isSettled: true },
      );
    } else if (spoken) {
      const test = choices[spoken.filterId];
      if (JSON.stringify(test) !== JSON.stringify(spoken.test)) {
        const { filterId: id, label } = spoken;
        setSpoken(makeChoice({ id, label }, test, choices));
      }
    }
  }

  const getText = (): string => {
    if (spoken?.kind === "reset") {
      return spoken.label === "clear" ?
          t`Filters cleared.`
        : t`Filters reset.`;
    }
    const isThere = filters.some(({ id }) => {
      return id === spoken?.filterId;
    });
    if (!spoken || !isThere) {
      return "";
    }
    const { label, test, count } = spoken;
    const unfollowed =
      count > 0
        ? plural(count, {
            one: "# block did not change.",
            other: "# blocks did not change.",
          })
        : "";
    return [describeFilterSentence({ label, test, i18n }), unfollowed]
      .filter(Boolean)
      .join(" ");
  };

  return {
    announcement: getText(),
    announceChoice: (
      filter: Readonly<DataPageDocument.Filter>,
      test: FilterTest | undefined,
    ) => {
      const { [filter.id]: _previous, ...others } = choices;
      const next = test ? { ...others, [filter.id]: test } : others;
      setSpoken(makeChoice(filter, test, next));
    },
    announceReset: (label: "clear" | "reset") => {
      setSpoken({ kind: "reset", label, isSettled: false });
    },
  };
}
