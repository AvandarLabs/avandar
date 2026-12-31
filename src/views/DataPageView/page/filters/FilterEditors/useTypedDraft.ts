import { useDebouncedCallback } from "@mantine/hooks";
import { useEffect, useRef, useState } from "react";
import type { RefObject } from "react";

const TYPING_PAUSE_MS = 300;

/** Writes a draft after a pause in typing, unless it changes nothing. */
function useDebouncedWrite({
  held,
  toValue,
  write,
}: {
  held: RefObject<string>;
  toValue: (draft: string) => string | undefined;
  write: (value: string) => void;
}) {
  return useDebouncedCallback(
    (draftText: string) => {
      const written = toValue(draftText);
      if (written !== undefined && written !== held.current) {
        held.current = written;
        write(written);
      }
    },
    { delay: TYPING_PAUSE_MS, flushOnUnmount: true },
  );
}

/**
 * What is being typed into a filter's inputs. It is written after a pause, on
 * blur, or as the inputs close. A value changed from outside, for example by an
 * undo, replaces the draft and whatever was still to be written. A draft left
 * half typed goes back to what the filter holds.
 */
export function useTypedDraft({
  value,
  toValue,
  write,
}: Readonly<{
  /** What the filter holds now. */
  value: string;
  /** What a draft stands for, or undefined while it is half typed. */
  toValue: (draft: string) => string | undefined;
  write: (value: string) => void;
}>): {
  draft: string;
  type: (draft: string) => void;
  finish: () => void;
} {
  const [draft, setDraft] = useState(value);
  // The last value written or received, to tell an outside change from ours.
  const held = useRef(value);
  const apply = useDebouncedWrite({ held, toValue, write });

  useEffect(
    function syncDraftFromValue() {
      if (value !== held.current) {
        apply.cancel();
        held.current = value;
        setDraft(value);
      }
    },
    [value, apply],
  );

  return {
    draft,
    type: (draftText) => {
      setDraft(draftText);
      apply(draftText);
    },
    finish: () => {
      apply.flush();
      if (toValue(draft) === undefined) {
        setDraft(held.current);
      }
    },
  };
}
