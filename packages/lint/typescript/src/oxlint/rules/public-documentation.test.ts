import { expect, it } from "vitest";
import { lintCommentCases } from "./lintCommentCases";

const UNDOCUMENTED_FACTS: ReadonlyArray<
  readonly [label: string, source: string, names: readonly string[]]
> = [
  ["bare export", "export const count = 1;", ["count"]],
  [
    "detached block",
    "/** File header. */\n\nexport function read() {}",
    ["read"],
  ],
  [
    "trailing block",
    "const seed = 1; /** About seed. */\nexport const count = seed;",
    ["count"],
  ],
  [
    "inline prefix on the preceding line",
    "run(); /** Not attached. */\nexport class Store {}",
    ["Store"],
  ],
  ["line comment", "// About count.\nexport const count = 1;", ["count"]],
  ["empty docstring", "/** */\nexport type Count = number;", ["Count"]],
  [
    "lint directive",
    "/* eslint-disable no-console */\nexport const count = 1;",
    ["count"],
  ],
  [
    "aliases of one local",
    "const count = 1; export { count as total, count as size };",
    ["count"],
  ],
  ["default identifier", "const count = 1; export default count;", ["count"]],
  [
    "one overload group",
    "export function read(x: string): string;\nexport function read(x: number): number;\nexport function read(x: string | number) { return x; }",
    ["read"],
  ],
  [
    "nested exported declaration",
    "/** Operations. */\nexport namespace Store { export const size = 1; const hidden = 2; }",
    ["size"],
  ],
  [
    "destructured export",
    "export const { count, total: size } = values;",
    ["count", "size"],
  ],
  [
    "two exported bindings",
    "export const count = 1, size = 2;",
    ["count", "size"],
  ],
  [
    "partly documented bindings",
    "export const /** Number of pages. */ count = 1, size = 2;",
    ["size"],
  ],
  [
    "class public methods only",
    "/** A store. */\nexport class Store { read() {} private hide() {} protected check() {} #reset() {} }",
    ["read"],
  ],
  [
    "undocumented interface member",
    "interface Reader { read(): void }\n/** A store. */\nexport class Store implements Reader { read() {} }",
    ["read"],
  ],
  [
    "static method does not inherit instance documentation",
    "interface Reader { /** Reads. */ read(): void }\n/** A store. */\nexport class Store implements Reader { static read() {} }",
    ["read"],
  ],
];
const ACCEPTED_SOURCES: ReadonlyArray<
  readonly [label: string, source: string]
> = [
  ["attached JSDoc", "/** Count. */\nexport const count = 1;"],
  ["CRLF", "/** Count. */\r\nexport const count = 1;"],
  ["inline JSDoc", "/** Count. */ export const count = 1;"],
  [
    "adjacent lint directive",
    "/** Count. */\n// oxlint-disable-next-line no-console -- Fixture\nexport const count = 1;",
  ],
  [
    "local export alias",
    "/** Count. */\nconst count = 1; export { count as total };",
  ],
  [
    "external re-exports",
    "export { read } from 'store'; export * from 'other';",
  ],
  [
    "imports re-exported locally",
    "import { read } from 'store'; export { read };",
  ],
  [
    "private declarations",
    "namespace Store { export const size = 1; }\nfunction read() { const count = 1; }",
  ],
  [
    "an overload group with docs",
    "/** Reads. */\nexport function read(x: string): string;\nexport function read(x: number): number;\nexport function read(x: string | number) { return x; }",
  ],
  [
    "owning interface docs",
    "interface Reader { /** Reads. */ read(): void }\n/** A store. */\nexport class Store implements Reader { read() {} }",
  ],
  ["source-free export", "export {};"],
];
const INHERITED_NAMESPACE_SOURCE: string = [
  "/** Inventory API. */",
  "export namespace Inventory {",
  "  interface Reader { /** Reads stock. */ read(): void }",
  "  interface StockReader extends Reader {}",
  "  /** A store of stock. */",
  "  export class Store implements StockReader { read() {} }",
  "}",
].join("\n");
const TOOL_NAME_PROSE_SOURCE: string =
  "/** Vitest source with one asserting test. */\nexport const source = 'fixture';";
const UNDOCUMENTED_MEMBERS: ReadonlyArray<
  readonly [label: string, filename: string, source: string, name: string]
> = [
  [
    "first documented binding",
    "sample.ts",
    "/** First count. */\nexport const count = 1, size = 2;",
    "size",
  ],
  [
    "class expression",
    "sample.ts",
    "/** Contains the store. */\nexport const Store = class { read() {} };",
    "read",
  ],
  [
    "JS object method",
    "sample.js",
    "/** Contains the store. */\nexport const Store = { read() {} };",
    "read",
  ],
  [
    "exported dotted namespace",
    "sample.ts",
    "/** Inventory API. */\nexport namespace Inventory.Stock { export const read = 1; }",
    "read",
  ],
];
const IMPORT_EQUALS_SOURCE: string =
  "import Reader = require('reader'); export { Reader };";

const readDiagnostics = lintCommentCases({
  ruleName: "public-documentation",
  cases: [
    ...UNDOCUMENTED_FACTS.map(([, source]) => {
      return { source };
    }),
    ...ACCEPTED_SOURCES.map(([, source]) => {
      return { source };
    }),
    { source: INHERITED_NAMESPACE_SOURCE },
    { source: TOOL_NAME_PROSE_SOURCE },
    ...UNDOCUMENTED_MEMBERS.map(([, filename, source]) => {
      return { filename, source };
    }),
    { source: IMPORT_EQUALS_SOURCE },
  ],
});

it.each(UNDOCUMENTED_FACTS)(
  "reports the undocumented public fact for %s",
  (_label, source, names) => {
    const diagnostics = readDiagnostics({ source });
    expect(
      diagnostics.map(({ code, message }) => {
        return [code, message];
      }),
    ).toEqual(
      names.map((name) => {
        return [
          "avandar(public-documentation)",
          expect.stringContaining(`\`${name}\` lacks attached documentation`),
        ];
      }),
    );
  },
);

it.each(ACCEPTED_SOURCES)("accepts %s", (_label, source) => {
  expect(readDiagnostics({ source })).toEqual([]);
});

it("honors a documented interface that inherits inside an exported namespace", () => {
  expect(readDiagnostics({ source: INHERITED_NAMESPACE_SOURCE })).toEqual([]);
});

it("accepts prose that starts with a tool name", () => {
  expect(readDiagnostics({ source: TOOL_NAME_PROSE_SOURCE })).toEqual([]);
});

it.each(UNDOCUMENTED_MEMBERS)(
  "reports the undocumented member of a %s",
  (_label, filename, source, name) => {
    const diagnostics = readDiagnostics({ filename, source });
    expect(
      diagnostics.map(({ message }) => {
        return message;
      }),
    ).toEqual([
      expect.stringContaining(`\`${name}\` lacks attached documentation`),
    ]);
  },
);

it("accepts an import equals alias re-exported from an external module", () => {
  expect(readDiagnostics({ source: IMPORT_EQUALS_SOURCE })).toEqual([]);
});
