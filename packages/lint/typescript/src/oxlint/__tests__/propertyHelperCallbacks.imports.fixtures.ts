import { createPropertyHelperFixture } from "./propertyHelperCallbacks.fixtures";
import type {
  ExpectedReport,
  PropertyHelperFixture,
} from "./propertyHelperCallbacks.fixtures";

const READ = "export const ids = rows.map((row) => row.id);";
const FIXED_READ = 'export const ids = rows.map(prop("id"));';

function _createReadReport(line: number): ExpectedReport {
  return { line, method: "map", helperCall: 'prop("id")' };
}

const PLACED_FIXTURES: readonly PropertyHelperFixture[] = [
  {
    name: "mergesNamed",
    before: ['import { isDefined } from "@avandar/utils";'],
    after: ['import { isDefined, prop } from "@avandar/utils";'],
  },
  {
    name: "mergesCommented",
    before: ["import {", "  isDefined, // guard", '} from "@avandar/utils";'],
    after: [
      "import {",
      "  isDefined, prop, // guard",
      '} from "@avandar/utils";',
    ],
  },
  {
    name: "addsBesideTypeImport",
    before: ['import type { Empty } from "@avandar/utils";'],
    after: [
      'import type { Empty } from "@avandar/utils";',
      'import { prop } from "@avandar/utils";',
    ],
  },
  {
    name: "addsBesideTypeOnlyUse",
    before: [
      'import { Empty } from "@avandar/utils";',
      "export type Blank = Empty<string>;",
    ],
    after: [
      'import { Empty } from "@avandar/utils";',
      'import { prop } from "@avandar/utils";',
      "export type Blank = Empty<string>;",
    ],
  },
  {
    name: "extendsBareImport",
    before: ['import "@avandar/utils";'],
    after: ['import { prop } from "@avandar/utils";'],
  },
  {
    name: "addsBesideNamespace",
    before: ['import * as Utils from "@avandar/utils";'],
    after: [
      'import * as Utils from "@avandar/utils";',
      'import { prop } from "@avandar/utils";',
    ],
  },
  {
    name: "addsBelowTrailingComment",
    before: ['import { rows } from "./rows"; // sample data'],
    after: [
      'import { rows } from "./rows"; // sample data',
      'import { prop } from "@avandar/utils";',
    ],
  },
  {
    name: "addsAboveFirstStatement",
    before: ['"use client";', "", "// Shared rows.", "", "/** Row ids. */"],
    after: [
      '"use client";',
      "",
      "// Shared rows.",
      "",
      'import { prop } from "@avandar/utils";',
      "",
      "/** Row ids. */",
    ],
  },
].map(({ name, before, after }) => {
  return createPropertyHelperFixture({
    path: `src/imports/${name}.ts`,
    lines: [...before, READ],
    reports: [_createReadReport(before.length + 1)],
    fixedLines: [...after, FIXED_READ],
  });
});

/** Imports the fix reuses, extends or adds, and names it must not capture. */
export const PROPERTY_HELPER_IMPORT_FIXTURES: readonly PropertyHelperFixture[] =
  [
    ...PLACED_FIXTURES,
    createPropertyHelperFixture({
      path: "src/imports/reusesAlias.ts",
      lines: ['import { prop as pick } from "@avandar/utils";', READ],
      reports: [_createReadReport(2)],
      fixedLines: [
        'import { prop as pick } from "@avandar/utils";',
        'export const ids = rows.map(pick("id"));',
      ],
    }),
    createPropertyHelperFixture({
      path: "src/imports/nameTaken.ts",
      lines: [
        "const prop = 1;",
        READ,
        "export const open = rows.filter((row) => row.isOpen === true);",
        "export { prop };",
      ],
      reports: [
        _createReadReport(2),
        { line: 3, method: "filter", helperCall: 'propEq("isOpen", true)' },
      ],
      fixedLines: [
        'import { propEq } from "@avandar/utils";',
        "",
        "const prop = 1;",
        READ,
        'export const open = rows.filter(propEq("isOpen", true));',
        "export { prop };",
      ],
      // Oxlint gives the line from before the import moved it down.
      reportsAfterFix: [_createReadReport(2)],
    }),
    createPropertyHelperFixture({
      path: "src/imports/shadowed.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        "export function list(prop: string) {",
        "  return [prop, rows.map((row) => row.id)];",
        "}",
        'export const names = rows.map(prop("name"));',
      ],
      reports: [_createReadReport(3)],
    }),
    createPropertyHelperFixture({
      path: "src/imports/helperUsedAsType.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        "export type Reader = typeof prop;",
        READ,
      ],
      reports: [_createReadReport(3)],
    }),
    createPropertyHelperFixture({
      path: "src/imports/script.ts",
      lines: ["const ids = rows.map((row) => row.id);"],
      reports: [_createReadReport(1)],
    }),
    createPropertyHelperFixture({
      path: "src/imports/callbackComment.ts",
      lines: [
        'import { prop } from "@avandar/utils";',
        "export const ids = rows.map((row) => {",
        "  // The id is unique within a page.",
        "  return row.id;",
        "});",
        'export const names = rows.map(prop("name"));',
      ],
      reports: [_createReadReport(2)],
    }),
  ];
