/** A source fixed under the root configuration, and the error it keeps. */
export type FixCase = Readonly<{
  source: string;
  extension?: string;
  unfixedRule?: string;
}>;

/** The file extensions each extension-sensitive fix is checked in. */
export const EXTENSIONS: readonly string[] = ["ts", "tsx", "js", "jsx"];
/** A concatenation the root configuration leaves as written. */
export const CONCATENATION_SOURCE: string =
  'const message = "hello " + name;\n';
/** Sources no native safe fix may change. */
export const UNSUPPORTED_SOURCES: readonly string[] = [
  "const count = 1 + 2;\n",
  "const value = unknownValue as number;\n",
  'import { value } from "missing-package";\n',
  'const label = "label" as string;\n',
];
/** A generic CRUD reader whose `as T` assertion its return type needs. */
export const CRUD_CONTRACT_SOURCE: string = `function createClient<T>(query: () => Promise<Array<Record<string, unknown>>>) {
  const client: { read: () => Promise<T> } = {
    read: async () => {
      const rows = await query();
      return rows[0] as T;
    },
  };
  return client;
}
`;
/** Concatenations whose runtime output depends on how a value coerces. */
export const COERCION_CASES: ReadonlyArray<
  readonly [source: string, output: string]
> = [
  [
    'const value = { [Symbol.toPrimitive](hint) { return hint; } };\nconsole.log("value=" + value);\n',
    "value=default\n",
  ],
  [
    'const value = { valueOf() { return 7; }, toString() { return "object"; } };\nconsole.log("value=" + value);\n',
    "value=7\n",
  ],
];

/**
 * Every case fixed under the root configuration, by the name its test reads
 * it with. All cases are fixed together in one oxlint run, then fixed again
 * in a second run that must change nothing, so the cases share those two
 * oxlint startups.
 */
export const FIX_CASES: ReadonlyMap<string, FixCase> = new Map([
  ...EXTENSIONS.map((extension): readonly [string, FixCase] => {
    return [
      `if braces ${extension}`,
      { source: "if (enabled) consume();\n", extension },
    ];
  }),
  ...EXTENSIONS.map((extension): readonly [string, FixCase] => {
    return [
      `concatenation ${extension}`,
      { source: CONCATENATION_SOURCE, extension },
    ];
  }),
  [
    "type-only import",
    {
      source:
        'import { Shape } from "./target";\nconst shape: Shape = { name: "a" };\n',
    },
  ],
  [
    "type-only export",
    {
      source:
        "/** Named value shape. */\ntype Shape = { name: string };\nexport { Shape };\n",
    },
  ],
  ["literal assertion", { source: 'const label = "label" as "label";\n' }],
  [
    "primitive assertion",
    { source: "const count: number = 1;\nconst copy = count as number;\n" },
  ],
  [
    "extension import",
    {
      source: 'import { value } from "./target.ts";\n\nconsole.log(value);\n',
      unfixedRule: "import(extensions)",
    },
  ],
  ...UNSUPPORTED_SOURCES.map((source): readonly [string, FixCase] => {
    return [`unsupported ${source}`, { source }];
  }),
  ["CRUD contract", { source: CRUD_CONTRACT_SOURCE }],
  ...COERCION_CASES.map(([source]): readonly [string, FixCase] => {
    return [`coercion ${source}`, { source, extension: "js" }];
  }),
]);
