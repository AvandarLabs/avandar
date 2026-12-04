import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

const IDENTIFIER_NAME_CODE = "avandar(identifier-names)";
const HANDLER_NAME_CODE = "avandar(handler-names)";

function _createReportedIdentifierFixtures(): GuidedFixture[] {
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
      codes: Array(4).fill(IDENTIFIER_NAME_CODE),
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

function _createHandlerNameFixtures(): GuidedFixture[] {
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
      codes: [HANDLER_NAME_CODE],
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
      codes: [HANDLER_NAME_CODE],
    },
    {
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
    },
  ];
}

/**
 * Builds TypeScript and TSX fixtures for `avandar/identifier-names` and
 * `avandar/handler-names`: type aliases, enums, type parameters and
 * function type parameters with denied names, which are reported; type
 * members and enum members, which are not; handler declarations in a
 * component and an ambient function, which are reported; and a reasoned
 * disable for each rule.
 */
export function createNamingFixtures(): GuidedFixture[] {
  return [
    ..._createReportedIdentifierFixtures(),
    ..._createExemptIdentifierFixtures(),
    ..._createHandlerNameFixtures(),
  ];
}
