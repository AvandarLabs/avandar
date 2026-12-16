/**
 * Tests value rule options, identifier/label locks, and value-shape switching
 * in `DatasetColumnMappingCreator`.
 */
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import { getOfferedRules } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/__tests__/DatasetColumnMappingCreator.fixtures";
import { CreatorHarness } from "@/views/OntologyDesignerApp/ConceptCreatorView/DatasetColumnAttributesBlock/DatasetColumnMappingCreator/__tests__/DatasetColumnMappingCreator.harness";

describe("DatasetColumnMappingCreator rules and locks", () => {
  it("offers no sum or average for a text column", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    expect(getOfferedRules()).toEqual([
      "Choose the most frequent value",
      "Choose the first value we see",
      "Get a count of how many values there are",
      "Choose the value that comes last alphabetically",
      "Choose the value that comes first alphabetically",
    ]);
  });

  it("labels max and min alphabetically on a text column", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    expect(getOfferedRules()).toContain(
      "Choose the value that comes last alphabetically",
    );
    expect(getOfferedRules()).toContain(
      "Choose the value that comes first alphabetically",
    );
  });

  it("offers neither maximum nor minimum for a yes/no column", () => {
    render(<CreatorHarness columnDataType="boolean" />);

    expect(getOfferedRules()).toEqual([
      "Choose the most frequent value",
      "Choose the first value we see",
      "Get a count of how many values there are",
    ]);
  });

  it("names max and min plainly on a number column", () => {
    render(<CreatorHarness columnDataType="bigint" />);

    expect(getOfferedRules()).toContain("Choose the maximum value");
    expect(getOfferedRules()).toContain("Choose the minimum value");
  });

  it("locks the rule select to the default for the dataset's ID column", () => {
    render(<CreatorHarness columnDataType="varchar" isIdentifierColumn />);

    const select = screen.getByRole("combobox", {
      name: /If there are multiple district values/,
    });
    expect(select).toBeDisabled();
    expect(select).toHaveValue("Choose the most frequent value");
    expect(select).toHaveAccessibleDescription(
      "ID fields keep their value as is.",
    );
  });

  it("leaves the rule select open for any other column", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    const select = screen.getByRole("combobox", {
      name: /If there are multiple district values/,
    });
    expect(select).toBeEnabled();
    expect(select).not.toHaveAccessibleDescription();
  });

  it("offers the one value or every value switch instead of a checkbox", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    expect(
      screen.getByRole("radiogroup", {
        name: "How many values district keeps",
      }),
    ).toBeInTheDocument();
    expect(
      screen.queryByRole("checkbox", { name: "Only allow one value" }),
    ).not.toBeInTheDocument();
  });

  it("hides the rule select once the field keeps every value", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    fireEvent.click(screen.getByRole("radio", { name: "Every value" }));

    expect(
      screen.queryByRole("combobox", {
        name: /If there are multiple district values/,
      }),
    ).not.toBeInTheDocument();
  });

  it("brings the rule select back when the field keeps one value again", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    fireEvent.click(screen.getByRole("radio", { name: "Every value" }));
    fireEvent.click(screen.getByRole("radio", { name: "One value" }));

    expect(
      screen.getByRole("combobox", {
        name: /If there are multiple district values/,
      }),
    ).toBeEnabled();
  });

  it("locks the switch to one value for the dataset's ID column", () => {
    render(<CreatorHarness columnDataType="varchar" isIdentifierColumn />);

    expect(screen.getByRole("radio", { name: "One value" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Every value" })).toBeDisabled();
  });

  it("says why the switch is locked for the dataset's ID column", () => {
    render(<CreatorHarness columnDataType="varchar" isIdentifierColumn />);

    expect(
      screen.getByRole("radiogroup", {
        name: "How many values district keeps",
      }),
    ).toHaveAccessibleDescription("ID fields keep their value as is.");
  });

  it("locks the switch to one value for the title field", () => {
    render(<CreatorHarness columnDataType="varchar" isLabelColumn />);

    expect(screen.getByRole("radio", { name: "One value" })).toBeChecked();
    expect(screen.getByRole("radio", { name: "Every value" })).toBeDisabled();
    expect(
      screen.getByRole("radiogroup", {
        name: "How many values district keeps",
      }),
    ).toHaveAccessibleDescription("The title field keeps one value.");
  });

  it("leaves the switch open and unexplained for any other field", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    expect(screen.getByRole("radio", { name: "Every value" })).toBeEnabled();
    expect(
      screen.getByRole("radiogroup", {
        name: "How many values district keeps",
      }),
    ).not.toHaveAccessibleDescription();
  });

  it("keeps the picked rule when the field switches to every value and back", () => {
    render(<CreatorHarness columnDataType="varchar" />);

    pickMantineSelectOption(
      /If there are multiple district values/,
      "Choose the first value we see",
    );
    fireEvent.click(screen.getByRole("radio", { name: "Every value" }));
    fireEvent.click(screen.getByRole("radio", { name: "One value" }));

    expect(
      screen.getByRole("combobox", {
        name: /If there are multiple district values/,
      }),
    ).toHaveValue("Choose the first value we see");
  });
});
