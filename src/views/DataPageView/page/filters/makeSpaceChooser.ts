import type { ComboboxStore } from "@mantine/core";
import type { KeyboardEvent } from "react";

/**
 * A key handler for the input of a list of options: Space chooses the option
 * the arrows are on, and otherwise types.
 */
export function makeSpaceChooser(
  combobox: ComboboxStore,
): (event: KeyboardEvent) => void {
  return (event) => {
    if (event.key === " " && combobox.getSelectedOptionIndex() >= 0) {
      event.preventDefault();
      combobox.clickSelectedOption();
    }
  };
}
