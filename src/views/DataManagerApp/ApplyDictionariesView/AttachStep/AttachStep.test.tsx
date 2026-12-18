import { beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@/test-utils";
import {
  COUNTY,
  GENDER,
  makeApplyFlow,
  makeApplyLookups,
  SEX_LIST,
  SEX_PICK,
} from "@/views/DataManagerApp/ApplyDictionariesView/__tests__/applyFlow.fixtures";
import { AttachStep } from "@/views/DataManagerApp/ApplyDictionariesView/AttachStep/AttachStep";
import type { DictionaryBinding } from "$/models/dataDictionaries/DictionaryBinding/DictionaryBinding";
import type { Dataset } from "$/models/datasets/Dataset/Dataset";
import type {
  ApplyDictionariesState,
  ColumnPick,
} from "@/views/DataManagerApp/ApplyDictionariesView/applyDictionariesReducer/applyDictionariesReducer";
import type { UnmatchedValues } from "@/views/DataManagerApp/ApplyDictionariesView/useUnmatchedValues";

const { saveMock } = vi.hoisted(() => {
  return { saveMock: vi.fn() };
});

vi.mock("@/views/DataManagerApp/ApplyDictionariesView/useSaveApply", () => {
  return {
    useSaveApply: () => {
      return [saveMock, false];
    },
  };
});

const DATASET = { id: "dataset-1", name: "Kings line list" } as Dataset.T;
const REFERENCE_PICK: ColumnPick = { ...SEX_PICK, mode: "reference" };

const READY_UNMATCHED: UnmatchedValues = {
  status: "ready",
  result: new Map([[GENDER.id, [{ value: "8", valueKey: "8", rowCount: 2 }]]]),
};

function _render({
  picks,
  existingBindings = [],
  unmatched = READY_UNMATCHED,
  resolutions = {
    [GENDER.id]: { "8": { action: "add", text: "Other" } },
  },
}: {
  picks: Record<string, ColumnPick>;
  existingBindings?: readonly DictionaryBinding.T[];
  unmatched?: UnmatchedValues;
  resolutions?: ApplyDictionariesState["resolutions"];
}) {
  const flow = makeApplyFlow({ unmatched });
  render(
    <AttachStep
      dataset={DATASET}
      columns={[GENDER, COUNTY]}
      existingBindings={existingBindings}
      flow={{
        ...flow,
        state: {
          ...flow.state,
          step: "save",
          picks,
          resolutions,
        },
      }}
      counts={{
        convertedCount: 0,
        attachedCount: Object.keys(picks).length,
        describedCount: 0,
        usedDictionaryCount: 1,
      }}
      lookups={makeApplyLookups()}
      summary=""
      preview={null}
    />,
  );
}

describe("AttachStep", () => {
  beforeEach(() => {
    saveMock.mockClear();
  });

  it("attaches each pick as reference, with the values added to its list", () => {
    _render({ picks: { [GENDER.id]: REFERENCE_PICK } });

    expect(
      screen.getByText(
        /Nothing in your data changes. 1 column keeps its values/,
      ),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Attach to Kings line list" }),
    );

    expect(saveMock).toHaveBeenCalledWith({
      kind: "attach",
      bindings: [
        {
          datasetColumnId: GENDER.id,
          dictionaryId: REFERENCE_PICK.dictionaryId,
          entryId: REFERENCE_PICK.entryId,
          codeListId: SEX_LIST.id,
          mode: "reference",
          direction: "decode",
          keepsOriginal: false,
          valueOverrides: [],
          isPinned: false,
        },
      ],
      addedPairs: [{ codeListId: SEX_LIST.id, code: "8", label: "Other" }],
    });
  });

  it("cannot attach while the unmatched values are still being read", () => {
    _render({
      picks: { [GENDER.id]: REFERENCE_PICK },
      unmatched: { status: "reading" },
    });

    expect(
      screen.getByRole("button", { name: "Attach to Kings line list" }),
    ).toBeDisabled();
  });

  it("cannot attach while two values add one code to a list, naming the code", () => {
    _render({
      picks: { [GENDER.id]: REFERENCE_PICK, [COUNTY.id]: REFERENCE_PICK },
      unmatched: {
        status: "ready",
        result: new Map([
          [GENDER.id, [{ value: "8", valueKey: "8", rowCount: 2 }]],
          [COUNTY.id, [{ value: "8", valueKey: "8", rowCount: 1 }]],
        ]),
      },
      resolutions: {
        [GENDER.id]: { "8": { action: "add", text: "Other" } },
        [COUNTY.id]: { "8": { action: "add", text: "Refused" } },
      },
    });

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The source value 8 is added twice to Sex (1/2/9). Change one of them on Unmatched values.",
    );
    expect(
      screen.getByRole("button", { name: "Attach to Kings line list" }),
    ).toBeDisabled();
  });

  it("offers to remove the dictionaries when every pick was cleared", () => {
    _render({
      picks: {},
      existingBindings: [{ datasetColumnId: GENDER.id } as DictionaryBinding.T],
    });

    const removeButton = screen.getByRole("button", {
      name: "Remove dictionaries from Kings line list",
    });
    expect(removeButton).toBeEnabled();
    fireEvent.click(removeButton);

    expect(saveMock).toHaveBeenCalledWith({
      kind: "attach",
      bindings: [],
      addedPairs: [],
    });
  });
});
