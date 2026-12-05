import { describe, expect, it } from "vitest";
import { ColumnCodes } from "$/models/dataDictionaries/ColumnCodes/ColumnCodes.ts";
import { SEX_PAIRS } from "$/models/dataDictionaries/ColumnCodes/ColumnCodesModule/__tests__/ColumnCodesModule.fixtures.ts";

describe("ColumnCodes.formatPairs", () => {
  it("writes codes with their labels and marks missing values", () => {
    expect(
      ColumnCodes.formatPairs({ direction: "decode", pairs: SEX_PAIRS }),
    ).toBe("1=Male, 2=Female, 9=Unknown (missing)");
  });

  it("says when a code has no label yet", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "decode",
        pairs: [{ ...SEX_PAIRS[0]!, label: "  " }],
      }),
    ).toBe("1=(no label)");
  });

  it("writes a label or code with a newline on one line", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "decode",
        pairs: [{ ...SEX_PAIRS[0]!, code: " 1\n", label: "Male\n  adult" }],
      }),
    ).toBe("1=Male adult");
  });

  it("quotes a label that holds a comma or an equals sign", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "decode",
        pairs: [
          { ...SEX_PAIRS[0]!, label: "Yes, confirmed" },
          { ...SEX_PAIRS[1]!, label: "a=b" },
        ],
      }),
    ).toBe('1="Yes, confirmed", 2="a=b"');
  });

  it("escapes a quote inside a quoted label", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "encode",
        pairs: [{ ...SEX_PAIRS[0]!, label: 'Said "no", twice' }],
      }),
    ).toBe('"Said \\"no\\", twice"');
  });

  it("leaves a quote alone in a label that needs no quoting", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "decode",
        pairs: [{ ...SEX_PAIRS[0]!, label: 'The "other" one' }],
      }),
    ).toBe('1=The "other" one');
  });

  it("lists only the labels for a column that holds labels", () => {
    expect(
      ColumnCodes.formatPairs({ direction: "encode", pairs: SEX_PAIRS }),
    ).toBe("Male, Female, Unknown (missing)");
  });

  it("stops after 30 pairs and says how many more there are", () => {
    const pairs = Array.from({ length: 42 }, (_, index) => {
      return {
        code: String(index),
        label: `Label ${index}`,
        acceptedSpellings: [],
        isMissing: false,
      };
    });

    const text = ColumnCodes.formatPairs({ direction: "decode", pairs });

    expect(text.endsWith("29=Label 29, and 12 more")).toBe(true);
  });
});

describe("ColumnCodes.formatPairs caps and brackets", () => {
  it("cuts a long label and a long code to 60 characters", () => {
    const text = ColumnCodes.formatPairs({
      direction: "decode",
      pairs: [
        { ...SEX_PAIRS[0]!, code: "c".repeat(80), label: "l".repeat(80) },
      ],
    });

    expect(text).toBe(`${"c".repeat(57)}...=${"l".repeat(57)}...`);
  });

  it("quotes a label or code that holds a bracket", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "decode",
        pairs: [{ ...SEX_PAIRS[0]!, code: "[1]", label: "Male]" }],
      }),
    ).toBe('"[1]"="Male]"');
  });

  it("quotes a code that holds a comma", () => {
    expect(
      ColumnCodes.formatPairs({
        direction: "decode",
        pairs: [{ ...SEX_PAIRS[0]!, code: "1,2" }],
      }),
    ).toBe('"1,2"=Male');
  });
});

describe("ColumnCodes.toPromptText", () => {
  it("escapes a quote", () => {
    expect(ColumnCodes.toPromptText('Said "no"')).toBe('Said \\"no\\"');
  });

  it("writes a newline as a space", () => {
    expect(ColumnCodes.toPromptText(" Male\n  adult ")).toBe("Male adult");
  });

  it("cuts long text to 60 characters", () => {
    expect(ColumnCodes.toPromptText("x".repeat(80))).toBe(
      `${"x".repeat(57)}...`,
    );
  });
});

describe("ColumnCodes.fitToPromptBudget", () => {
  it("keeps every text that fits", () => {
    expect(ColumnCodes.fitToPromptBudget(["a", "", "b"])).toEqual({
      isKept: [true, true, true],
      hiddenCount: 0,
    });
  });

  it("leaves out texts from the first one past the budget", () => {
    const half = "x".repeat(ColumnCodes.MAX_PROMPT_CODES_CHARS / 2);

    expect(
      ColumnCodes.fitToPromptBudget([half, "", half, "y", "", "z"]),
    ).toEqual({
      isKept: [true, true, true, false, true, false],
      hiddenCount: 2,
    });
  });
});

describe("ColumnCodes.formatHiddenCodesNote", () => {
  it("says how many columns' code lists were left out", () => {
    expect(ColumnCodes.formatHiddenCodesNote(0)).toBeUndefined();
    expect(ColumnCodes.formatHiddenCodesNote(1)).toBe(
      "and 1 more column with a code list",
    );
    expect(ColumnCodes.formatHiddenCodesNote(3)).toBe(
      "and 3 more columns with code lists",
    );
  });
});

describe("ColumnCodes.formatDescription", () => {
  it("cuts a long description to 120 characters", () => {
    const text = ColumnCodes.formatDescription("word ".repeat(40));

    expect(text?.length).toBeLessThanOrEqual(120);
    expect(text?.endsWith("...")).toBe(true);
  });

  it("gives nothing for a blank description", () => {
    expect(ColumnCodes.formatDescription("   ")).toBeUndefined();
  });
});
