import { useState } from "react";
import type { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import type { FilterTest } from "$/models/DataPage/filters/AppliedFilter.types";
import type { FilterChoices } from "$/models/DataPage/filters/FilterChoices/FilterChoices";
import type { FilterBarProps } from "./FilterBar.types";

/** The last thing done to the filters, which is what is said aloud. */
export type SpokenFilterChange =
  | {
      kind: "choice";
      filterId: string;
      label: string;
      test: FilterTest | undefined;
      count: number;
    }
  | { kind: "reset"; label: "clear" | "reset"; isSettled: boolean };

function _makeChoice({
  filter,
  test,
  choices,
  countUnfollowed,
}: {
  filter: Readonly<{ id: string; label: string }>;
  test: FilterTest | undefined;
  choices: FilterChoices;
  countUnfollowed: FilterBarProps["countUnfollowed"];
}): SpokenFilterChange {
  const { id, label } = filter;
  const count = test ? countUnfollowed(choices, id) : 0;
  return { kind: "choice", filterId: id, label, test, count };
}

/** What is to be said once the choices are no longer those last heard. */
function _getAfterChange({
  spoken,
  choices,
  countUnfollowed,
}: {
  spoken: SpokenFilterChange | undefined;
  choices: FilterChoices;
  countUnfollowed: FilterBarProps["countUnfollowed"];
}): SpokenFilterChange | undefined {
  if (spoken?.kind === "reset") {
    // The first change is the reset itself. Any later one undoes it.
    return spoken.isSettled ? undefined : { ...spoken, isSettled: true };
  }
  if (!spoken) {
    return spoken;
  }
  const test = choices[spoken.filterId];
  if (JSON.stringify(test) === JSON.stringify(spoken.test)) {
    return spoken;
  }
  const filter = { id: spoken.filterId, label: spoken.label };
  return _makeChoice({ filter, test, choices, countUnfollowed });
}

/**
 * Keeps the last thing done to some filters, and brings it up to date when the
 * choices change from outside, for example by an undo.
 */
export function useSpokenFilterChange({
  choices,
  countUnfollowed,
}: Readonly<Pick<FilterBarProps, "choices" | "countUnfollowed">>): {
  spoken: SpokenFilterChange | undefined;
  announceChoice: (
    filter: Readonly<DataPageDocument.Filter>,
    test: FilterTest | undefined,
  ) => void;
  announceReset: (label: "clear" | "reset") => void;
} {
  const [spoken, setSpoken] = useState<SpokenFilterChange>();
  const choicesKey = JSON.stringify(choices);
  const [heardKey, setHeardKey] = useState(choicesKey);
  if (choicesKey !== heardKey) {
    setHeardKey(choicesKey);
    const nextSpoken = _getAfterChange({
      spoken,
      choices,
      countUnfollowed,
    });
    if (nextSpoken !== spoken) {
      setSpoken(nextSpoken);
    }
  }
  return {
    spoken,
    announceChoice: (filter, test) => {
      const { [filter.id]: _previous, ...others } = choices;
      const nextChoices = test ? { ...others, [filter.id]: test } : others;
      setSpoken(
        _makeChoice({ filter, test, choices: nextChoices, countUnfollowed }),
      );
    },
    announceReset: (label) => {
      setSpoken({ kind: "reset", label, isSettled: false });
    },
  };
}
