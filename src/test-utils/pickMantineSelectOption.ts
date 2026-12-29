import { fireEvent, screen, within } from "@testing-library/react";

function _queryOption({
  dropdown,
  optionLabel,
}: {
  dropdown: HTMLElement;
  optionLabel: string;
}): HTMLElement | null {
  return within(dropdown).queryByRole("option", {
    name: optionLabel,
    hidden: true,
  });
}

function _findSmallestDropdownWithOption(options: {
  dropdowns: readonly HTMLElement[];
  optionLabel: string;
  comboboxLabel: RegExp | string;
}): HTMLElement {
  const { dropdowns, optionLabel, comboboxLabel } = options;
  const matchingDropdowns = dropdowns.filter((dropdown) => {
    return Boolean(_queryOption({ dropdown, optionLabel }));
  });
  const sortedDropdowns = [...matchingDropdowns].sort(
    (dropdownA, dropdownB) => {
      const countA = within(dropdownA).queryAllByRole("option", {
        hidden: true,
      }).length;
      const countB = within(dropdownB).queryAllByRole("option", {
        hidden: true,
      }).length;
      return countA - countB;
    },
  );
  const targetDropdown = sortedDropdowns[0];
  if (targetDropdown === undefined) {
    throw new Error(
      `Could not find option "${optionLabel}" for combobox: ${String(comboboxLabel)}`,
    );
  }
  return targetDropdown;
}

/**
 * Picks an option from a Mantine `Select` in unit tests.
 *
 * Mantine 9 keeps dropdown portals mounted with `display: none` and does not
 * toggle `aria-expanded` under happy-dom when using `fireEvent.click`. Dropdown
 * nodes are rendered in the same order as their combobox inputs, so we resolve
 * the target list by combobox index and fall back to the smallest matching
 * dropdown when labels overlap across selects.
 */
export function pickMantineSelectOption(
  comboboxLabel: RegExp | string,
  optionLabel: string,
): void {
  const comboboxes = screen.getAllByRole("combobox");
  const combobox = screen.getByRole("combobox", { name: comboboxLabel });
  const comboboxIndex = comboboxes.indexOf(combobox);
  fireEvent.click(combobox);
  fireEvent.focus(combobox);

  const dropdowns = Array.from(
    document.querySelectorAll<HTMLElement>(".mantine-Select-dropdown"),
  );
  const dropdownByIndex = dropdowns[comboboxIndex];
  const indexedOption = dropdownByIndex
    ? _queryOption({ dropdown: dropdownByIndex, optionLabel })
    : null;
  if (indexedOption) {
    fireEvent.click(indexedOption);
    return;
  }

  const targetDropdown = _findSmallestDropdownWithOption({
    dropdowns,
    optionLabel,
    comboboxLabel,
  });
  fireEvent.click(
    within(targetDropdown).getByRole("option", {
      name: optionLabel,
      hidden: true,
    }),
  );
}

/**
 * Returns the Mantine Select dropdown element for a labeled combobox.
 * Use it, for example, to inspect a select's options in a component test.
 */
export function getMantineSelectDropdown(
  comboboxLabel: RegExp | string,
): HTMLElement {
  const comboboxes = screen.getAllByRole("combobox");
  const combobox = screen.getByRole("combobox", { name: comboboxLabel });
  const comboboxIndex = comboboxes.indexOf(combobox);
  const dropdowns = Array.from(
    document.querySelectorAll<HTMLElement>(".mantine-Select-dropdown"),
  );
  const dropdown = dropdowns[comboboxIndex];
  if (!dropdown) {
    throw new Error(
      `Could not find dropdown for combobox: ${String(comboboxLabel)}`,
    );
  }
  return dropdown;
}
