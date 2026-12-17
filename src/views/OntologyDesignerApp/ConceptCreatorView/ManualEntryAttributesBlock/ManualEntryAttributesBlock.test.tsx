import { useForm } from "@avandar/ui/hooks";
import { describe, expect, it } from "vitest";
import { fireEvent, render, screen, within } from "@/test-utils";
import { getMantineSelectDropdown } from "@/test-utils/pickMantineSelectOption";
import { typeCharacters } from "@/test-utils/typeCharacters";
import { getDefaultConceptFormValues } from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import { ConceptTitleFieldSelect } from "@/views/OntologyDesignerApp/ConceptCreatorView/ConceptTitleFieldSelect";
import { ManualEntryAttributesBlock } from "@/views/OntologyDesignerApp/ConceptCreatorView/ManualEntryAttributesBlock/ManualEntryAttributesBlock";
import type {
  ConceptFormSubmitValues,
  ConceptFormValues,
} from "@/views/OntologyDesignerApp/ConceptCreatorView/conceptFormTypes";
import type { ReactNode } from "react";

/** The manual fields over a fresh form, with the title select below them. */
function BlockHarness(): ReactNode {
  const conceptForm = useForm<ConceptFormValues, ConceptFormSubmitValues>({
    initialValues: getDefaultConceptFormValues(),
    transformValues: (values) => {
      return { ...values, attributes: [] };
    },
  });
  return (
    <>
      <ManualEntryAttributesBlock
        conceptForm={conceptForm}
        conceptId={conceptForm.getValues().id}
      />
      <ConceptTitleFieldSelect
        conceptForm={conceptForm}
        singularConceptName="Death"
      />
    </>
  );
}

function _getNameInputs(): HTMLInputElement[] {
  return screen.getAllByRole<HTMLInputElement>("textbox", {
    name: /Field name/,
  });
}

/** Adds a manual field and types its name one character at a time. */
function _addField(name: string): void {
  fireEvent.click(screen.getByRole("button", { name: "Add field" }));
  const nameInput = _getNameInputs().at(-1)!;
  fireEvent.change(nameInput, { target: { value: "" } });
  typeCharacters(nameInput, name);
}

function _getTitleOptionLabels(): Array<string | null> {
  return within(getMantineSelectDropdown(/used as a Death's name/))
    .queryAllByRole("option", { hidden: true })
    .map((option) => {
      return option.textContent;
    });
}

describe("ManualEntryAttributesBlock", () => {
  it("keeps focus in a field's name while it is typed", () => {
    render(<BlockHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Add field" }));
    const nameInput = _getNameInputs()[0]!;
    nameInput.focus();

    typeCharacters(nameInput, " one");

    expect(nameInput).toHaveValue("New field one");
    expect(nameInput).toHaveFocus();
  });

  it("offers each field as the title under the name typed so far", () => {
    render(<BlockHarness />);

    _addField("Age");
    _addField("Sex");

    expect(_getTitleOptionLabels()).toEqual(["Age", "Sex"]);
  });

  it("keeps the later fields' names when an earlier field is removed", () => {
    render(<BlockHarness />);
    _addField("Age");
    _addField("Sex");
    const removeAgeButton = screen.getAllByRole("button").find((button) => {
      return button.textContent === "";
    });

    fireEvent.click(removeAgeButton!);

    expect(
      _getNameInputs().map((input) => {
        return input.value;
      }),
    ).toEqual(["Sex"]);
    expect(_getTitleOptionLabels()).toEqual(["Sex"]);
  });
});
