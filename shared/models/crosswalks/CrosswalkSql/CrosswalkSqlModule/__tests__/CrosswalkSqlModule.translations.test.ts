import { describe, expect, it } from "vitest";
import { CrosswalkSql } from "$/models/crosswalks/CrosswalkSql/CrosswalkSql.ts";
import {
  makePair,
  SEX_129,
  SEX_MFU,
} from "$/models/crosswalks/CrosswalkSql/CrosswalkSqlModule/__tests__/CrosswalkSqlModule.fixtures.ts";

describe("CrosswalkSql.getTranslationOutputs", () => {
  it("outputs each pair's own label when the list is the primary one", () => {
    expect(
      CrosswalkSql.getTranslationOutputs({
        pairs: SEX_129,
        primaryPairs: SEX_129,
        isPrimaryList: true,
        codesOutputAs: "labels",
      }).map(({ output }) => {
        return output;
      }),
    ).toEqual(["Male", "Female", "Unknown"]);
  });

  it("outputs the primary list's labels for a second coding, by label or accepted spelling", () => {
    const outputs = CrosswalkSql.getTranslationOutputs({
      pairs: [
        makePair("M", " MALE "),
        makePair("F", "fem"),
        makePair("X", "Other"),
      ],
      primaryPairs: [makePair("1", "Male"), makePair("2", "Female", ["fem"])],
      isPrimaryList: false,
      codesOutputAs: "labels",
    });

    expect(
      outputs.map(({ output }) => {
        return output;
      }),
    ).toEqual(["Male", "Female", "Other"]);
  });

  it("outputs the primary list's codes in codes mode, and nothing for a pair with no counterpart", () => {
    expect(
      CrosswalkSql.getTranslationOutputs({
        pairs: SEX_MFU,
        primaryPairs: SEX_129,
        isPrimaryList: false,
        codesOutputAs: "codes",
      }).map(({ output }) => {
        return output;
      }),
    ).toEqual(["1", "2", undefined]);
  });
});

describe("CrosswalkSql.toTranslation", () => {
  it("decodes a second coding to the primary list's labels", () => {
    const conversion = CrosswalkSql.toTranslation({
      pairs: SEX_MFU,
      primaryPairs: SEX_129,
      isPrimaryList: false,
      holdsLabels: false,
      codesOutputAs: "labels",
    });

    expect(conversion.direction).toBe("decode");
    expect(
      conversion.pairs.map((pair) => {
        return [pair.code, pair.label];
      }),
    ).toEqual([
      ["M", "Male"],
      ["F", "Female"],
      ["X", "Other"],
    ]);
    expect(conversion.overrides).toEqual([]);
  });

  it("empties a code with no counterpart in codes mode rather than passing it through", () => {
    const conversion = CrosswalkSql.toTranslation({
      pairs: SEX_MFU,
      primaryPairs: SEX_129,
      isPrimaryList: false,
      holdsLabels: false,
      codesOutputAs: "codes",
    });

    expect(
      conversion.pairs.map((pair) => {
        return [pair.code, pair.label];
      }),
    ).toEqual([
      ["M", "1"],
      ["F", "2"],
    ]);
    expect(conversion.overrides).toEqual([{ value: "X", action: "empty" }]);
  });

  it("encodes labels and accepted spellings to the primary codes, emptying every spelling with no counterpart", () => {
    const conversion = CrosswalkSql.toTranslation({
      pairs: SEX_MFU,
      primaryPairs: SEX_129,
      isPrimaryList: false,
      holdsLabels: true,
      codesOutputAs: "codes",
    });

    expect(conversion.direction).toBe("encode");
    expect(
      conversion.pairs.map((pair) => {
        return [pair.code, pair.label, pair.acceptedSpellings];
      }),
    ).toEqual([
      ["1", "male", ["man"]],
      ["2", "Female", []],
    ]);
    expect(conversion.overrides).toEqual([{ value: "Other", action: "empty" }]);
  });

  it("lets a code whose label is blank pass through in labels mode", () => {
    const conversion = CrosswalkSql.toTranslation({
      pairs: [makePair("1", "Male"), makePair("5", " ")],
      primaryPairs: [makePair("1", "Male"), makePair("5", " ")],
      isPrimaryList: true,
      holdsLabels: false,
      codesOutputAs: "labels",
    });

    expect(
      conversion.pairs.map((pair) => {
        return pair.code;
      }),
    ).toEqual(["1"]);
    expect(conversion.overrides).toEqual([]);
  });
});

describe("CrosswalkSql.getGovernedDataType", () => {
  it("is text in labels mode", () => {
    expect(
      CrosswalkSql.getGovernedDataType({
        codesOutputAs: "labels",
        primaryPairs: SEX_129,
      }),
    ).toBe("varchar");
  });

  it("is a whole number in codes mode when every primary code is one", () => {
    expect(
      CrosswalkSql.getGovernedDataType({
        codesOutputAs: "codes",
        primaryPairs: SEX_129,
      }),
    ).toBe("bigint");
    expect(
      CrosswalkSql.getGovernedDataType({
        codesOutputAs: "codes",
        primaryPairs: SEX_MFU,
      }),
    ).toBe("varchar");
  });
});

describe("CrosswalkSql.getCodeListFingerprint", () => {
  it("is stable across calls", () => {
    expect(CrosswalkSql.getCodeListFingerprint(SEX_129)).toBe(
      CrosswalkSql.getCodeListFingerprint(
        SEX_129.map((pair) => {
          return { ...pair };
        }),
      ),
    );
    expect(CrosswalkSql.getCodeListFingerprint(SEX_129)).toMatch(
      /^p1\.[0-9a-f]{16}$/,
    );
  });

  it("changes when a label changes", () => {
    expect(
      CrosswalkSql.getCodeListFingerprint([
        makePair("1", "Man"),
        ...SEX_129.slice(1),
      ]),
    ).not.toBe(CrosswalkSql.getCodeListFingerprint(SEX_129));
  });

  it("ignores the order of a pair's keys", () => {
    const reordered = SEX_129.map((pair) => {
      return {
        isMissing: pair.isMissing,
        acceptedSpellings: pair.acceptedSpellings,
        label: pair.label,
        code: pair.code,
      };
    });

    expect(CrosswalkSql.getCodeListFingerprint(reordered)).toBe(
      CrosswalkSql.getCodeListFingerprint(SEX_129),
    );
  });
});
