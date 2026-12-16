import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { fireEvent, screen } from "@/test-utils";
import { pickMantineSelectOption } from "@/test-utils/pickMantineSelectOption";
import {
  CASE_ID_COLUMN,
  columnFill,
  NYS_DICTIONARY_ID,
  ONSET_COLUMN,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/__tests__/mapStep.fixtures";
import {
  expectFill,
  renderMappingPane,
} from "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/__tests__/MappingPane.fixtures";

const { useFillExampleMock } = vi.hoisted(() => {
  return { useFillExampleMock: vi.fn() };
});

vi.mock(
  "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useFillExample/useFillExample",
  async (importOriginal) => {
    const original =
      await importOriginal<
        typeof import("@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useFillExample/useFillExample")
      >();
    return {
      ...original,
      useFillExample: useFillExampleMock,
    };
  },
);
vi.mock(
  "@/views/DataManagerApp/CrosswalkView/MapLayoutsStep/MappingPane/useDictionaryNames",
  () => {
    return {
      useDictionaryNames: () => {
        return new Map([[NYS_DICTIONARY_ID, "NYS codes"]]);
      },
    };
  },
);
vi.mock("@/hooks/workspaces/useCurrentWorkspace", () => {
  return {
    useCurrentWorkspace: () => {
      return { id: "workspace-1", slug: "demo" };
    },
  };
});

/** jsdom has no `document.fonts`, which autosize textareas listen to. */
beforeAll(() => {
  Object.defineProperty(document, "fonts", {
    configurable: true,
    value: { addEventListener: vi.fn(), removeEventListener: vi.fn() },
  });
});

describe("MappingPane value conversions", () => {
  beforeEach(() => {
    useFillExampleMock.mockReset();
    useFillExampleMock.mockReturnValue({
      status: "ready",
      result: [
        { before: "1", after: "Male" },
        { before: "7", after: undefined },
      ],
    });
  });

  it("reads text as a date with the format detected in it", () => {
    const dispatch = renderMappingPane({
      column: ONSET_COLUMN,
      fill: columnFill("onset_dt"),
    });

    pickMantineSelectOption("Change the values", "Read as a date");

    expectFill(dispatch, ONSET_COLUMN.id, {
      ...columnFill("onset_dt"),
      convert: { kind: "parse_date", format: "%m/%d/%Y" },
    });
  });

  it("multiplies with a preset factor", () => {
    const fill = {
      ...columnFill("age_mo"),
      convert: { kind: "multiply" as const, factor: 1 / 12 },
    };
    const dispatch = renderMappingPane({ column: ONSET_COLUMN, fill });

    pickMantineSelectOption("Factor", "Years to months");

    expectFill(dispatch, ONSET_COLUMN.id, {
      ...fill,
      convert: { kind: "multiply", factor: 12 },
    });
  });

  it("trims spaces and changes letter case", () => {
    const fill = {
      ...columnFill("CaseNo"),
      convert: {
        kind: "trim_and_fix_case" as const,
        letterCase: "keep" as const,
      },
    };
    const dispatch = renderMappingPane({ fill });

    fireEvent.click(screen.getByRole("radio", { name: "UPPERCASE" }));

    expectFill(dispatch, CASE_ID_COLUMN.id, {
      ...fill,
      convert: { kind: "trim_and_fix_case", letterCase: "upper" },
    });
  });

  it("pads with zeros to a chosen length", () => {
    const fill = {
      ...columnFill("CaseNo"),
      convert: { kind: "pad_text" as const, length: 5 },
    };
    const dispatch = renderMappingPane({ fill });

    fireEvent.change(screen.getByRole("textbox", { name: "Length" }), {
      target: { value: "9" },
    });

    expectFill(dispatch, CASE_ID_COLUMN.id, {
      ...fill,
      convert: { kind: "pad_text", length: 9 },
    });
  });

  it("does not pad to a length the combined dataset cannot hold", () => {
    const fill = {
      ...columnFill("CaseNo"),
      convert: { kind: "pad_text" as const, length: 5 },
    };
    const dispatch = renderMappingPane({ fill });

    fireEvent.change(screen.getByRole("textbox", { name: "Length" }), {
      target: { value: "65" },
    });

    expect(dispatch).not.toHaveBeenCalled();
  });

  it("multiplies by a number of its own", () => {
    const fill = {
      ...columnFill("age_mo"),
      convert: { kind: "multiply" as const, factor: 3 },
    };
    const dispatch = renderMappingPane({ column: ONSET_COLUMN, fill });

    fireEvent.change(screen.getByRole("textbox", { name: "Multiply by" }), {
      target: { value: "2.5" },
    });

    expectFill(dispatch, ONSET_COLUMN.id, {
      ...fill,
      convert: { kind: "multiply", factor: 2.5 },
    });
  });

  it("reads a date in a format of its own, sent when the field is left or Enter is pressed", () => {
    const fill = {
      ...columnFill("onset_dt"),
      convert: { kind: "parse_date" as const, format: "%d.%m.%Y" },
    };
    const dispatch = renderMappingPane({ column: ONSET_COLUMN, fill });
    const formatInput = screen.getByRole("textbox", { name: "Format" });

    fireEvent.change(formatInput, { target: { value: "%d-%m-%Y" } });
    fireEvent.change(formatInput, { target: { value: "%d-%m-%y" } });
    expect(dispatch).not.toHaveBeenCalled();
    fireEvent.blur(formatInput);
    expect(dispatch).toHaveBeenCalledTimes(1);
    expectFill(dispatch, ONSET_COLUMN.id, {
      ...fill,
      convert: { kind: "parse_date", format: "%d-%m-%y" },
    });

    fireEvent.change(formatInput, { target: { value: "%d/%m/%Y" } });
    fireEvent.keyDown(formatInput, { key: "Enter" });
    expect(dispatch).toHaveBeenCalledTimes(2);
    expectFill(dispatch, ONSET_COLUMN.id, {
      ...fill,
      convert: { kind: "parse_date", format: "%d/%m/%Y" },
    });
  });

  it("never sends a blank date format", () => {
    const fill = {
      ...columnFill("onset_dt"),
      convert: { kind: "parse_date" as const, format: "%d.%m.%Y" },
    };
    const dispatch = renderMappingPane({ column: ONSET_COLUMN, fill });
    const formatInput = screen.getByRole("textbox", { name: "Format" });

    fireEvent.change(formatInput, { target: { value: "  " } });
    fireEvent.blur(formatInput);

    expect(dispatch).not.toHaveBeenCalled();
  });
});
