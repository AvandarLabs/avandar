import { beforeAll, describe, expect, it, vi } from "vitest";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { fireEvent, screen, within } from "@/test-utils";
import {
  BASE_DESCRIBE_PROPOSAL,
  makeTextColumn,
  NOTES_KEY,
  renderDescribeColumnsStep,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/__tests__/DescribeColumnsStep.fixtures";

/** jsdom has no `document.fonts`, which autosize textareas listen to. */
beforeAll(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
  });
});

describe("DescribeColumnsStep editing and navigation", () => {
  it("gives every included entry a description box, including ones with no value list", () => {
    renderDescribeColumnsStep();
    expect(
      screen.getByRole("textbox", { name: "Description of gender" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Description of clinic_notes" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("textbox", { name: "Description of visit_summary" }),
    ).toBeInTheDocument();
  });

  it("leaves out an entry that was not included", () => {
    renderDescribeColumnsStep({
      proposal: DictionaryProposal.setEntryIncluded(BASE_DESCRIBE_PROPOSAL, {
        entryKey: NOTES_KEY,
        isIncluded: false,
      }),
    });
    expect(
      screen.queryByRole("textbox", { name: "Description of clinic_notes" }),
    ).not.toBeInTheDocument();
  });

  it("shows where an entry's column came from, its kind, and what it holds", () => {
    renderDescribeColumnsStep();
    const block = screen.getByRole("group", { name: "gender" });
    expect(within(block).getByText(/GENDER/)).toBeInTheDocument();
    expect(within(block).getByText(/Categorical/)).toBeInTheDocument();
    expect(within(block).getByText(/1, 2, 9/)).toBeInTheDocument();
  });

  it("types a description for an entry", () => {
    const { dispatch } = renderDescribeColumnsStep();
    fireEvent.change(
      screen.getByRole("textbox", { name: "Description of clinic_notes" }),
      { target: { value: "Free text from intake" } },
    );
    expect(dispatch).toHaveBeenCalledWith({
      type: "set_entry_description",
      entryKey: NOTES_KEY,
      description: "Free text from intake",
    });
  });

  it("says a suggested description is a suggestion on its own box", () => {
    const suggested = DictionaryProposal.suggestEntryDescription(
      BASE_DESCRIBE_PROPOSAL,
      {
        entryKey: NOTES_KEY,
        description: "Nurse notes.",
      },
    );
    renderDescribeColumnsStep({ proposal: suggested });
    expect(
      screen.getByRole("textbox", { name: "Description of clinic_notes" }),
    ).toHaveAccessibleDescription(
      "Suggested from the column. Edit it or keep it.",
    );
    expect(
      screen.getByRole("textbox", { name: "Description of visit_summary" }),
    ).not.toHaveAccessibleDescription();
  });

  describe("when suggestions cannot run", () => {
    it.each(["unavailable", "declined"] as const)(
      "turns every Suggest button off and says why when %s",
      (availability) => {
        renderDescribeColumnsStep({ availability });
        expect(
          screen.getByRole("button", { name: "Suggest all" }),
        ).toBeDisabled();
        expect(
          screen.getByRole("button", {
            name: "Suggest a description for gender",
          }),
        ).toBeDisabled();
        expect(
          screen.getByText(/You can still write the descriptions yourself/),
        ).toBeInTheDocument();
      },
    );

    it("still lets the user type a description", () => {
      const { dispatch } = renderDescribeColumnsStep({
        availability: "unavailable",
      });
      fireEvent.change(
        screen.getByRole("textbox", { name: "Description of gender" }),
        { target: { value: "Sex" } },
      );
      expect(dispatch).toHaveBeenCalled();
    });
  });

  describe("with many entries", () => {
    it("lists all 60 and counts them", () => {
      const columns = Array.from({ length: 60 }, (_item, index) => {
        return makeTextColumn(`column_${index}`);
      });
      renderDescribeColumnsStep({
        proposal: DictionaryProposal.fromColumnProfiles(columns),
      });
      expect(screen.getAllByRole("textbox")).toHaveLength(60);
      expect(screen.getByText("60 entries")).toBeInTheDocument();
    });
  });

  describe("with nothing included", () => {
    const NONE = DictionaryProposal.fromColumnProfiles([]);

    it("says there is nothing to describe", () => {
      renderDescribeColumnsStep({ proposal: NONE });
      expect(screen.getByText("Nothing to describe")).toBeInTheDocument();
      expect(screen.queryByRole("textbox")).not.toBeInTheDocument();
    });

    it("goes back to Review, where entries are included, and holds Next", () => {
      const { dispatch } = renderDescribeColumnsStep({
        proposal: NONE,
        hasValuesToMap: false,
      });
      expect(
        screen.getByRole("button", { name: "Next: save" }),
      ).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(dispatch).toHaveBeenCalledWith({
        type: "go_to_step",
        step: "review",
      });
    });
  });

  describe("footer", () => {
    it("goes back to Map values when there are values to map", () => {
      const { dispatch } = renderDescribeColumnsStep({ hasValuesToMap: true });
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(dispatch).toHaveBeenCalledWith({
        type: "go_to_step",
        step: "label",
      });
    });

    it("goes back to Review when Map values was skipped", () => {
      const { dispatch } = renderDescribeColumnsStep({ hasValuesToMap: false });
      fireEvent.click(screen.getByRole("button", { name: "Back" }));
      expect(dispatch).toHaveBeenCalledWith({
        type: "go_to_step",
        step: "review",
      });
    });

    it("goes on to Save", () => {
      const { dispatch } = renderDescribeColumnsStep();
      fireEvent.click(screen.getByRole("button", { name: "Next: save" }));
      expect(dispatch).toHaveBeenCalledWith({
        type: "go_to_step",
        step: "save",
      });
    });
  });
});
