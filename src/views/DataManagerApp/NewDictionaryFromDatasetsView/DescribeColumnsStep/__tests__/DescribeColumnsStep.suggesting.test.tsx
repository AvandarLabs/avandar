import { beforeAll, describe, expect, it, vi } from "vitest";
import { DictionaryProposal } from "$/models/dataDictionaries/DictionaryProposal/DictionaryProposal";
import { fireEvent, screen, within } from "@/test-utils";
import {
  BASE_DESCRIBE_PROPOSAL,
  GENDER_KEY,
  IN_POPOVER,
  NOTES_KEY,
  renderDescribeColumnsStep,
  SUMMARY_KEY,
  withTypedDescription,
} from "@/views/DataManagerApp/NewDictionaryFromDatasetsView/DescribeColumnsStep/__tests__/DescribeColumnsStep.fixtures";

/** jsdom has no `document.fonts`, which autosize textareas listen to. */
beforeAll(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
  });
});

describe("DescribeColumnsStep suggestions", () => {
  describe("Suggest for one entry", () => {
    it("fills an empty box right away", () => {
      const { onSuggest } = renderDescribeColumnsStep();
      fireEvent.click(
        screen.getByRole("button", {
          name: "Suggest a description for clinic_notes",
        }),
      );
      expect(onSuggest).toHaveBeenCalledWith({
        entryKeys: [NOTES_KEY],
        rewritableEntryKeys: [NOTES_KEY],
      });
    });

    it("asks first when the box has text, and says the suggestion may rewrite it", async () => {
      const { onSuggest } = renderDescribeColumnsStep({
        proposal: withTypedDescription(
          BASE_DESCRIBE_PROPOSAL,
          NOTES_KEY,
          "Free text the nurse wrote",
        ),
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: "Suggest a description for clinic_notes",
        }),
      );
      expect(onSuggest).not.toHaveBeenCalled();
      expect(
        await screen.findByText(
          "The suggestion uses what you wrote and may rewrite it.",
        ),
      ).toBeInTheDocument();
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Suggest and rewrite",
          ...IN_POPOVER,
        }),
      );
      expect(onSuggest).toHaveBeenCalledWith({
        entryKeys: [NOTES_KEY],
        rewritableEntryKeys: [NOTES_KEY],
      });
    });

    it("sends nothing when the user cancels the note", async () => {
      const { onSuggest } = renderDescribeColumnsStep({
        proposal: withTypedDescription(
          BASE_DESCRIBE_PROPOSAL,
          NOTES_KEY,
          "Free text the nurse wrote",
        ),
      });
      fireEvent.click(
        screen.getByRole("button", {
          name: "Suggest a description for clinic_notes",
        }),
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Cancel", ...IN_POPOVER }),
      );
      expect(onSuggest).not.toHaveBeenCalled();
    });

    it("does not ask before replacing an earlier suggestion", () => {
      const suggested = DictionaryProposal.suggestEntryDescription(
        BASE_DESCRIBE_PROPOSAL,
        {
          entryKey: NOTES_KEY,
          description: "Nurse notes.",
        },
      );
      const { onSuggest } = renderDescribeColumnsStep({ proposal: suggested });
      fireEvent.click(
        screen.getByRole("button", {
          name: "Suggest a description for clinic_notes",
        }),
      );
      expect(onSuggest).toHaveBeenCalledTimes(1);
    });
  });

  describe("Suggest all", () => {
    it("runs right away on every included entry when none has a description", () => {
      const { onSuggest } = renderDescribeColumnsStep();
      fireEvent.click(screen.getByRole("button", { name: "Suggest all" }));
      expect(onSuggest).toHaveBeenCalledWith({
        entryKeys: [GENDER_KEY, NOTES_KEY, SUMMARY_KEY],
        rewritableEntryKeys: [],
      });
    });

    it("lists the entries that have a description, checked, before it rewrites any", async () => {
      const { onSuggest } = renderDescribeColumnsStep({
        proposal: withTypedDescription(
          withTypedDescription(
            BASE_DESCRIBE_PROPOSAL,
            GENDER_KEY,
            "Sex at birth",
          ),
          NOTES_KEY,
          "Free text",
        ),
      });
      fireEvent.click(screen.getByRole("button", { name: "Suggest all" }));
      expect(onSuggest).not.toHaveBeenCalled();
      const gender = await screen.findByRole("checkbox", {
        name: "gender",
        ...IN_POPOVER,
      });
      const notes = screen.getByRole("checkbox", {
        name: "clinic_notes",
        ...IN_POPOVER,
      });
      expect(gender).toBeChecked();
      expect(notes).toBeChecked();
      expect(
        screen.queryByRole("checkbox", { name: "visit_summary" }),
      ).not.toBeInTheDocument();
    });

    it("leaves out of the run an entry the user unchecks, and always fills empty ones", async () => {
      const { onSuggest } = renderDescribeColumnsStep({
        proposal: withTypedDescription(
          withTypedDescription(
            BASE_DESCRIBE_PROPOSAL,
            GENDER_KEY,
            "Sex at birth",
          ),
          NOTES_KEY,
          "Free text",
        ),
      });
      fireEvent.click(screen.getByRole("button", { name: "Suggest all" }));
      fireEvent.click(
        await screen.findByRole("checkbox", { name: "gender", ...IN_POPOVER }),
      );
      fireEvent.click(
        await screen.findByRole("button", {
          name: "Suggest and rewrite",
          ...IN_POPOVER,
        }),
      );
      expect(onSuggest).toHaveBeenCalledWith({
        entryKeys: [NOTES_KEY, SUMMARY_KEY],
        rewritableEntryKeys: [NOTES_KEY],
      });
    });

    it("runs on only the empty entries when every written one is unchecked", async () => {
      const { onSuggest } = renderDescribeColumnsStep({
        proposal: withTypedDescription(
          BASE_DESCRIBE_PROPOSAL,
          GENDER_KEY,
          "Sex at birth",
        ),
      });
      fireEvent.click(screen.getByRole("button", { name: "Suggest all" }));
      fireEvent.click(
        await screen.findByRole("checkbox", { name: "gender", ...IN_POPOVER }),
      );
      fireEvent.click(
        await screen.findByRole("button", { name: "Suggest", ...IN_POPOVER }),
      );
      expect(onSuggest).toHaveBeenCalledWith({
        entryKeys: [NOTES_KEY, SUMMARY_KEY],
        rewritableEntryKeys: [],
      });
    });
  });

  describe("while suggestions run or fail", () => {
    it("shows the entry being suggested as busy and holds every Suggest button", () => {
      renderDescribeColumnsStep({
        statusByEntryKey: new Map([[NOTES_KEY, "pending"]]),
        isSuggesting: true,
      });
      const busy = screen.getByRole("button", {
        name: "Suggest a description for clinic_notes",
      });
      expect(busy).toHaveAttribute("data-loading", "true");
      expect(
        screen.getByRole("button", {
          name: "Suggest a description for gender",
        }),
      ).toBeDisabled();
      expect(
        screen.getByRole("button", { name: "Suggest all" }),
      ).toBeDisabled();
    });

    it("says how far a run of several entries has got", () => {
      renderDescribeColumnsStep({
        isSuggesting: true,
        progress: { done: 12, total: 50 },
      });
      expect(screen.getByText("Suggested 12 of 50")).toBeInTheDocument();
    });

    it("says on the entry that its suggestion did not come back", () => {
      renderDescribeColumnsStep({
        statusByEntryKey: new Map([[NOTES_KEY, "failed"]]),
      });
      const block = screen.getByRole("group", { name: "clinic_notes" });
      expect(
        within(block).getByText(
          "The suggestion did not come back. Try again or write it yourself.",
        ),
      ).toBeInTheDocument();
      expect(
        within(screen.getByRole("group", { name: "gender" })).queryByText(
          /did not come back/,
        ),
      ).not.toBeInTheDocument();
    });
  });
});
