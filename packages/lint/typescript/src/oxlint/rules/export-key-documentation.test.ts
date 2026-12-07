import { expect, it } from "vitest";
import { getCommentDiagnostics } from "./CommentRuleTestHelpers";

it.each([
  [
    "bare data and method keys",
    "export const Store = { count: 1, read() {} };",
    ["count", "read"],
  ],
  [
    "static literals with a spread",
    "export const Store = { ...base, 'content-id': 1, ['read']() {}, [dynamic]: 2 };",
    ["content-id", "read"],
  ],
  [
    "detached key doc",
    "export const Store = {\n/** Reads. */\n\nread() {}\n};",
    ["read"],
  ],
  [
    "local owning type without member documentation",
    "type Reader = { read(): void }; export const Store: Reader = { read() {} };",
    ["read"],
  ],
  [
    "unrelated documented member",
    "interface Reader { /** Reads. */ read(): void }\nexport const Store = { read() {} };",
    ["read"],
  ],
  [
    "as const wrapper",
    "export const Store = { count: 1 } as const;",
    ["count"],
  ],
  [
    "local alias export",
    "const Store = { read() {} }; export { Store };",
    ["read"],
  ],
  [
    "getter/setter pair",
    "export const Store = { get count() { return 1; }, set count(value) {} };",
    ["count"],
  ],
  [
    "unrelated same-name contract in another namespace",
    "namespace Other { export interface Reader { /** Reads. */ read(): void } }\ninterface Reader { read(): void }\nexport const Store: Reader = { read() {} };",
    ["read"],
  ],
])("reports an undocumented exported key for %s", (_label, source, names) => {
  const diagnostics = getCommentDiagnostics({
    ruleName: "export-key-documentation",
    source,
  });
  expect(
    diagnostics.map(({ code, message }) => {
      return [code, message];
    }),
  ).toEqual(
    names.map((name) => {
      return [
        "avandar(export-key-documentation)",
        expect.stringContaining(`\`${name}\` lacks attached documentation`),
      ];
    }),
  );
});

it.each([
  [
    "attached key documentation",
    "export const Store = { /** Reads. */ read() {} };",
  ],
  [
    "documented local owning interface",
    "interface Reader { /** Reads. */ read(): void }\nexport const Store: Reader = { read() {} };",
  ],
  [
    "documented inherited owner",
    "interface Base { /** Reads. */ read(): void }\ninterface Reader extends Base {}\nexport const Store = { read() {} } satisfies Reader;",
  ],
  [
    "documented owning type intersection",
    "type Reader = { /** Reads. */ read(): void }; export const Store: Reader & { extra?: string } = { read() {} };",
  ],
  [
    "documented local helper with existing safe move",
    "/** Reads store state. */\nfunction read() {}\nexport const Store = {\n  read,\n};",
  ],
  [
    "nested object is its parent's data",
    "export const Store = { /** Config. */ config: { count: 1 } };",
  ],
  [
    "private and factory-created objects",
    "const local = { read() {} }; export const Store = makeStore(local);",
  ],
  [
    "opaque external owner",
    "import type { Reader } from 'reader'; export const Store: Reader = { read() {} };",
  ],
  [
    "one accessor owns the property docs",
    "export const Store = { /** Value. */ get count() { return 1; }, set count(value) {} };",
  ],
])("accepts %s", (_label, source) => {
  expect(
    getCommentDiagnostics({ ruleName: "export-key-documentation", source }),
  ).toEqual([]);
});

it("reports keys outside a local contract even when a token names an unrelated type", () => {
  const source = [
    "type Reader = { /** Reads. */ read(): void };",
    "/** Exposes the reader with statistics. */",
    "export const Store = { read() {}, count: 1 } satisfies Reader;",
  ].join("\n");
  const diagnostics = getCommentDiagnostics({
    ruleName: "export-key-documentation",
    source,
  });
  expect(
    diagnostics.map(({ message }) => {
      return message;
    }),
  ).toEqual([expect.stringContaining("`count` lacks attached documentation")]);
});

it("ignores the source object of a destructured export", () => {
  const source =
    "export const { count, total: size, ...rest } = { count: 1, total: 2 };";
  expect(
    getCommentDiagnostics({ ruleName: "export-key-documentation", source }),
  ).toEqual([]);
});

it.each([
  "import type { Reader } from 'reader'; type Alias = Reader;",
  "import type { Reader } from 'reader'; interface Alias extends Reader {}",
  "import type { Reader } from 'reader'; type Alias = Reader & Record<string, unknown>;",
])(
  "defers keys whose owning contract is external through %s",
  (declarations) => {
    const source = `${declarations}\nexport const Store: Alias = { read() {} };`;
    expect(
      getCommentDiagnostics({ ruleName: "export-key-documentation", source }),
    ).toEqual([]);
  },
);
