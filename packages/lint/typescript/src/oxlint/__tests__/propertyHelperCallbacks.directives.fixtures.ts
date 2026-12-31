import { makePropertyHelperFixtureFromInput } from "./propertyHelperCallbacks.fixtures";
import type { PropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";

type FixtureList = PropertyHelperFixture[];

const READ = "export const ids = rows.map((row) => row.id);";
const RULE = "avandar/property-helper-callbacks";

/** Sources whose disable comment covers `READ`, by the comment's form. */
const DISABLED_SOURCES: Record<string, string[]> = {
  reasonWithoutDashes: [
    `// oxlint-disable-next-line ${RULE} because the type fails`,
    READ,
  ],
  reasonAfterTightDashes: [`// oxlint-disable-next-line ${RULE}--reason`, READ],
  spaceSeparatedRules: [`// oxlint-disable-next-line no-console ${RULE}`, READ],
  blanketWithTightReason: ["// oxlint-disable-next-line --reason", READ],
  // The comment covers the line below it as well.
  nextLineOnSameLine: [`/* oxlint-disable-next-line ${RULE} */ ${READ}`, ""],
  lineSpanningLines: [
    `${READ} /* oxlint-disable-line ${RULE} --`,
    "   the type fails */",
  ],
  blanketLineSpanningLines: [`${READ} /* oxlint-disable-line --`, "   why */"],
};

const DISABLED_FIXTURES: FixtureList = Object.entries(DISABLED_SOURCES).map(
  ([name, source]) => {
    return makePropertyHelperFixtureFromInput({
      path: `src/disabled/${name}.ts`,
      lines: [
        ...source,
        "export const hasPositive = [0, 1].some((v) => v > 0);",
      ],
      reports: [
        { line: source.length + 1, method: "some", helperCall: "valGt(0)" },
      ],
      fixedLines: [
        'import { valGt } from "@avandar/utils";',
        "",
        ...source,
        "export const hasPositive = [0, 1].some(valGt(0));",
      ],
    });
  },
);

/** Sources whose comment names the rule but does not cover `READ`. */
const ENABLED_SOURCES: Record<string, string[]> = {
  ruleOnlyInReason: [`// oxlint-disable-next-line no-console -- ${RULE}`, READ],
  lineCommentBeforeCallback: [`/* oxlint-disable-line ${RULE} */ ${READ}`],
  otherRuleSpanningLines: [
    `${READ} /* oxlint-disable-line no-console --`,
    "   why */",
  ],
};

const ENABLED_FIXTURES: FixtureList = Object.entries(ENABLED_SOURCES).map(
  ([name, source]) => {
    return makePropertyHelperFixtureFromInput({
      path: `src/enabled/${name}.ts`,
      lines: source,
      reports: [
        {
          line:
            source.findIndex((line) => {
              return line.includes(READ);
            }) + 1,
          method: "map",
          helperCall: 'prop("id")',
        },
      ],
      fixedLines: [
        'import { prop } from "@avandar/utils";',
        "",
        ...source.map((line) => {
          return line.replace(READ, 'export const ids = rows.map(prop("id"));');
        }),
      ],
    });
  },
);

/** Disable comments, and whether each keeps `--fix` away from a callback. */
export const PROPERTY_HELPER_DIRECTIVE_FIXTURES: FixtureList = [
  ...DISABLED_FIXTURES,
  ...ENABLED_FIXTURES,
];
