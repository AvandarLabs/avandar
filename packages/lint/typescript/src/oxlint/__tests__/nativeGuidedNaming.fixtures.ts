import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

const IDENTIFIER_NAME_CODE = "avandar(identifier-names)";
const HANDLER_NAME_CODE = "avandar(handler-names)";

/** Builds the expected `identifier-names` code for each quoted name. */
function _buildIdentifierCodes(names: readonly string[]): string[] {
  return names.map((name) => {
    return `${IDENTIFIER_NAME_CODE} ${name}`;
  });
}

function _createReportedTypeFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/identifierNames/typeBindings.ts",
      source: [
        "type n = number;",
        "enum val {",
        "  next = 1,",
        "}",
        "function _read<prev>(value: prev): prev {",
        "  return value;",
        "}",
        "type Listener = (next: n) => void;",
        "",
        "const listener: Listener = (count) => {",
        "  console.log(count);",
        "};",
        "listener(_read(val.next));",
        "",
      ].join("\n"),
      codes: _buildIdentifierCodes(["n", "val", "prev", "next"]),
    },
  ];
}

function _createReportedDeclarationFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/identifierNames/interfaceName.ts",
      source: [
        "interface n {",
        "  value: number;",
        "}",
        "",
        "const count: n = { value: 1 };",
        "console.log(count);",
        "",
      ].join("\n"),
      codes: [..._buildIdentifierCodes(["n"]), "avandar(object-type-style)"],
    },
    {
      path: "src/identifierNames/namespaceName.ts",
      source: [
        "namespace matrix {",
        "  export const size = 1;",
        "}",
        "",
        "console.log(matrix.size);",
        "",
      ].join("\n"),
      codes: [..._buildIdentifierCodes(["matrix"]), "typescript(no-namespace)"],
    },
  ];
}

function _createReportedSignatureFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/identifierNames/methodSignature.ts",
      source: [
        "type Page = { size: number };",
        "type Pager = { prev(next: Page): void };",
        "",
        "const pager: Pager = {",
        "  prev: (current) => {",
        "    console.log(current);",
        "  },",
        "};",
        "pager.prev({ size: 1 });",
        "",
      ].join("\n"),
      codes: _buildIdentifierCodes(["next"]),
    },
    {
      path: "src/identifierNames/parameterProperty.ts",
      source: [
        "class CursorError extends Error {",
        "  constructor(",
        "    private prev: number,",
        "    readonly val: number = 1,",
        "  ) {",
        "    super(String(prev + val));",
        "  }",
        "}",
        "",
        "class PageError extends Error {",
        "  constructor(prev: number) {",
        "    super(String(prev));",
        "  }",
        "}",
        "",
        "console.log(new CursorError(1), new PageError(1));",
        "",
      ].join("\n"),
      codes: _buildIdentifierCodes(["prev"]),
    },
  ];
}

function _createExemptIdentifierFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/identifierNames/typeMembers.ts",
      source: [
        "type Page = { next: number; readonly val?: string };",
        "type Pager = { prev(page: Page): void };",
        "enum Direction {",
        "  next = 1,",
        "  prev = 2,",
        "}",
        "",
        "const page: Page = { next: Direction.prev, val: 'a' };",
        "const pager: Pager = {",
        "  prev: (current) => {",
        "    console.log(current);",
        "  },",
        "};",
        "pager.prev(page);",
        "",
      ].join("\n"),
      codes: [],
    },
    {
      path: "src/identifierNames/disabledType.ts",
      source: [
        "// oxlint-disable-next-line avandar/identifier-names -- Matrix math",
        "type matrix = number[][];",
        "",
        "const grid: matrix = [[1]];",
        "console.log(grid);",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}

function _createReportedHandlerFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/handlerNames/Field.tsx",
      source: [
        "type Props = Readonly<{ handleKey: () => void }>;",
        "",
        "/** Shows a field. */",
        "export function Field(props: Props): React.JSX.Element {",
        "  const handleChange = (): void => {",
        "    props.handleKey();",
        "  };",
        "  return <input onChange={handleChange} />;",
        "}",
        "",
      ].join("\n"),
      codes: [`${HANDLER_NAME_CODE} handleChange`],
    },
    {
      path: "src/handlerNames/declared.ts",
      source: [
        "declare function handlePaste(): void;",
        "",
        "const editor = { handlePaste: handlePaste };",
        "editor.handlePaste();",
        "",
      ].join("\n"),
      codes: [`${HANDLER_NAME_CODE} handlePaste`],
    },
    {
      path: "src/handlerNames/overloads.ts",
      source: [
        "function handleInput(): void;",
        "function handleInput(value: number): void;",
        "function handleInput(value?: number): void {",
        "  console.log(value);",
        "}",
        "",
        "handleInput();",
        "",
      ].join("\n"),
      codes: [`${HANDLER_NAME_CODE} handleInput`],
    },
  ];
}

function _createDisabledHandlerFixture(): GuidedFixture {
  return {
    path: "src/handlerNames/disabledHandler.ts",
    source: [
      "// oxlint-disable-next-line avandar/handler-names -- Library callback",
      "const handleEvent = (): void => {",
      "  console.log(1);",
      "};",
      "handleEvent();",
      "",
    ].join("\n"),
    codes: [],
  };
}

/**
 * Builds TypeScript and TSX fixtures for `avandar/identifier-names` and
 * `avandar/handler-names`: type aliases, interfaces, namespaces, enums, type
 * parameters, signature parameters and plain constructor parameters with
 * denied names, which are reported; type members, enum members and
 * parameter properties, which are not; handler declarations in a component,
 * an ambient function and an overloaded function, each reported once; and a
 * reasoned disable for each rule.
 */
export function createNamingFixtures(): GuidedFixture[] {
  return [
    ..._createReportedTypeFixtures(),
    ..._createReportedDeclarationFixtures(),
    ..._createReportedSignatureFixtures(),
    ..._createExemptIdentifierFixtures(),
    ..._createReportedHandlerFixtures(),
    _createDisabledHandlerFixture(),
  ];
}
