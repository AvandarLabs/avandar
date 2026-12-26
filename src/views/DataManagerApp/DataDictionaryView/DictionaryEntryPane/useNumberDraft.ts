import { useState } from "react";

function _toNumber(value: string | number): number | undefined {
  return typeof value === "number" ? value : undefined;
}

type NumberDraft = {
  /** What the number field shows: the typed text, or the stored number. */
  value: string | number;
  onChange: (value: string | number) => void;
};

/**
 * Keeps what a person has typed into a number field, so a partial entry such
 * as a lone minus sign stays on screen while the stored number is still
 * empty. The typed text only wins while it parses to the stored number. Once
 * the stored number changes some other way, the field shows that number.
 */
export function useNumberDraft(
  storedNumber: number | undefined,
  onNumberChange: (number: number | undefined) => void,
): NumberDraft {
  const [draft, setDraft] = useState<string | number>(storedNumber ?? "");
  const isDraftCurrent = _toNumber(draft) === storedNumber;
  return {
    value: isDraftCurrent ? draft : (storedNumber ?? ""),
    onChange: (value) => {
      setDraft(value);
      onNumberChange(_toNumber(value));
    },
  };
}
