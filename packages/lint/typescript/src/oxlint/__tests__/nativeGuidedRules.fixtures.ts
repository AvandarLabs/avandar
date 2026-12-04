/** A file linted under the root configuration and the codes it must get. */
export type GuidedFixture = Readonly<{
  path: string;
  source: string;
  codes: readonly string[];
}>;

const COLLECTION_LOOP_CODE = "avandar(collection-loops)";
const ITEMS_HELPER_HEADER = "function _run(items: number[]): void {";

/** Wraps statements in a module-private helper, then calls it. */
function _buildHelperSource({
  header,
  bodyLines,
  call,
}: Readonly<{
  header: string;
  bodyLines: readonly string[];
  call: string;
}>): string {
  const indentedLines = bodyLines.map((line) => {
    return `  ${line}`;
  });
  return [header, ...indentedLines, "}", "", call, ""].join("\n");
}

function _createReportedLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/forOf.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: ["for (const item of items) {", "  console.log(item);", "}"],
        call: "_run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE],
    },
    {
      path: "src/collectionLoops/indexWalk.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "for (let index: number = 0; index < items.length; index++) {",
          "  console.log(items[index]);",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE],
    },
    {
      path: "src/collectionLoops/LoopList.tsx",
      source: [
        "/** Lists each key. */",
        "export function LoopList(",
        "  props: Readonly<{ record: Record<string, number> }>,",
        "): React.JSX.Element {",
        "  const keys: string[] = [];",
        "  for (const key in props.record) {",
        "    keys.push(key);",
        "  }",
        "  return <p>{keys.join()}</p>;",
        "}",
        "",
      ].join("\n"),
      codes: [COLLECTION_LOOP_CODE],
    },
  ];
}

function _createExemptLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/awaitedLoop.ts",
      source: _buildHelperSource({
        header: "async function _run(items: number[]): Promise<void> {",
        bodyLines: [
          "for (const item of items) {",
          "  await Promise.resolve(item);",
          "}",
        ],
        call: "await _run([1]);",
      }),
      codes: [],
    },
  ];
}

function _createDisabledLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/disabledLoop.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "// oxlint-disable-next-line avandar/collection-loops -- Early exit",
          "outer: for (const item of items) {",
          "  if (item > 0) {",
          "    break outer;",
          "  }",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [],
    },
    {
      path: "src/collectionLoops/wrappedDisableLoop.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "/* oxlint-disable-next-line avandar/collection-loops --",
          "   Reason wrapped to stay within the comment width */",
          "for (const item of items) {",
          "  console.log(item);",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [],
    },
  ];
}

function _createIndexScopeFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/shadowedIndex.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "for (let index = 0; index < items.length; index++) {",
          "  for (let index = 0; index < 3; index++) {",
          "    console.log(index);",
          "  }",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE, "eslint(no-shadow)"],
    },
    _createIndexWriteFixture({
      path: "src/collectionLoops/indexWrite.ts",
      writeLine: "[index] = [index + 1];",
    }),
  ];
}

/** Builds an index walk whose body writes the index, so it is not reported. */
function _createIndexWriteFixture({
  path,
  writeLine,
}: Readonly<{ path: string; writeLine: string }>): GuidedFixture {
  return {
    path,
    source: _buildHelperSource({
      header: ITEMS_HELPER_HEADER,
      bodyLines: [
        "for (let index = 0; index < items.length; index++) {",
        "  if (items[index] === 0) {",
        `    ${writeLine}`,
        "  }",
        "}",
      ],
      call: "_run([1]);",
    }),
    codes: [],
  };
}

function _createTypedIndexWriteFixtures(): GuidedFixture[] {
  return [
    ["indexWriteAs.ts", "(index as number) = index + 1;"],
    ["indexWriteSatisfies.ts", "(index satisfies number) = index + 1;"],
    ["indexWriteNonNull.ts", "index!++;"],
    ["indexWriteTypeAssertion.ts", "(<number>index) += 1;"],
  ].map(([fileName, writeLine]) => {
    return _createIndexWriteFixture({
      path: `src/collectionLoops/${fileName}`,
      writeLine,
    });
  });
}

function _createPerPassLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/awaitedOnce.ts",
      source: _buildHelperSource({
        header: "async function _run(items: number[]): Promise<void> {",
        bodyLines: [
          "for (const item of await Promise.resolve(items)) {",
          "  console.log(item);",
          "}",
        ],
        call: "await _run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE],
    },
    {
      path: "src/collectionLoops/awaitUsingLoop.ts",
      source: _buildHelperSource({
        header:
          "async function _run(items: AsyncDisposable[]): Promise<void> {",
        bodyLines: [
          "for (const item of items) {",
          "  await using handle = item;",
          "  console.log(handle);",
          "}",
        ],
        call: "await _run([]);",
      }),
      codes: [],
    },
  ];
}

/**
 * Builds TypeScript and TSX fixtures for `avandar/collection-loops`: loops
 * it reports, a shadowed index, an index written in the body, including
 * through a type wrapper, loops whose await or `await using` runs once or on
 * every pass, and loops under a reasoned disable in line form, on a labeled
 * loop, and in wrapped block form.
 */
export function createCollectionLoopFixtures(): GuidedFixture[] {
  return [
    ..._createReportedLoopFixtures(),
    ..._createExemptLoopFixtures(),
    ..._createDisabledLoopFixtures(),
    ..._createIndexScopeFixtures(),
    ..._createTypedIndexWriteFixtures(),
    ..._createPerPassLoopFixtures(),
  ];
}

/**
 * Builds TSX fixtures for `avandar/class-declarations`: a plain class it
 * reports and a React error boundary that extends an imported library class.
 */
export function createClassDeclarationFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/classDeclarations/Store.tsx",
      source: [
        "/** Holds one value. */",
        "export class Store {",
        "  value: number = 1;",
        "}",
        "",
      ].join("\n"),
      codes: ["avandar(class-declarations)"],
    },
    {
      path: "src/classDeclarations/Boundary.tsx",
      source: [
        'import { Component } from "react";',
        "",
        "type Props = Readonly<{ children: React.ReactNode }>;",
        "",
        "/** Renders its children. */",
        "export class Boundary extends Component<Props> {",
        "  render(): React.ReactNode {",
        "    return this.props.children;",
        "  }",
        "}",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}
