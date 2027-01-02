import {
  BUILDER_NEGATIVES,
  CONSUMER_NEGATIVES,
  OPTION_NEGATIVES,
} from "./noStatelessCreateModuleNegatives.fixtures";

/** Rule slug for stateless module builder integration fixtures. */
export const RULE_NAME = "no-stateless-create-module";
/** Expected diagnostic text for stateless module builder fixtures. */
export const MESSAGE =
  "avlint-ts-036: Use plain objects for stateless modules. This builder returns only functions or constants without state or mixins. Check generated API consumers before replacing the module with an object. See packages/lint/docs/rules/no-stateless-create-module.md.";
const prefix = 'import { createModule as make } from "@avandar/modules";\n';
const options = "{ builder: () => ({ twice: x => x * 2 }) }";
const construction = `export const MathOps = make("MathOps", ${options});\n`;

function _withBuilder({
  body,
  declarations = "",
  consumers = "",
}: {
  body: string;
  declarations?: string;
  consumers?: string;
}) {
  return `${prefix}${declarations}export const MathOps = make("MathOps", { builder: () => ${body} });\n${consumers}`;
}

type PositiveFixture = {
  path: string;
  source: string;
  line: number;
  target: string;
  last?: boolean;
};

const positives: PositiveFixture[] = [
  { path: "alias.ts", source: prefix + construction, line: 2, target: "make" },
  {
    path: "direct.ts",
    source: `import { createModule } from "@avandar/modules";\n${construction.replace("make(", "createModule(")}`,
    line: 2,
    target: "createModule",
  },
  {
    path: "constant.ts",
    source: _withBuilder({
      body: "({ version: 2, label: 'math', active: true, none: null })",
    }),
    line: 2,
    target: "make",
  },
  {
    path: "other-primitives.ts",
    source: _withBuilder({
      body: "({ signed: -2, large: 2n, label: `math` })",
    }),
    line: 2,
    target: "make",
  },
  {
    path: "empty-state.ts",
    source:
      prefix +
      construction.replace(
        options,
        "{ state: {}, builder: () => ({ twice: x => x * 2 }) }",
      ),
    line: 2,
    target: "make",
  },
  {
    path: "method.ts",
    source: _withBuilder({ body: "({ twice(x: number) { return x * 2; } })" }),
    line: 2,
    target: "make",
  },
  {
    path: "function-expression.ts",
    source:
      prefix +
      construction.replace(
        "() => ({ twice: x => x * 2 })",
        "function () { return { twice: function (x) { return x * 2; } }; }",
      ),
    line: 2,
    target: "make",
  },
  {
    path: "primitive-alias.ts",
    source: _withBuilder({
      body: "({ factor, twice: x => x * factor })",
      declarations: "const base = 2; const factor = base;\n",
    }),
    line: 3,
    target: "make",
  },
  {
    path: "helper-alias.ts",
    source: _withBuilder({
      body: "({ alias, twice: x => alias(x) })",
      declarations:
        "function double(x: number) { return x * 2; }\nconst alias = double;\n",
    }),
    line: 4,
    target: "make",
  },
  {
    path: "helper-in-builder.ts",
    source: _withBuilder({
      body: "{ const factor = 2; const twice = x => x * factor; return { twice, factor }; }",
    }),
    line: 2,
    target: "make",
  },
  {
    path: "transitive-pure.ts",
    source: _withBuilder({
      body: "({ twice })",
      declarations:
        "const factor = 2;\nfunction scale(x) { return x * factor; }\nconst twice = x => scale(x);\n",
    }),
    line: 5,
    target: "make",
  },
  {
    path: "invocation-local.ts",
    source: _withBuilder({
      body: "({ twice(x) { const value = { result: x * 2 }; return value.result; } })",
    }),
    line: 2,
    target: "make",
  },
  {
    path: "nested-function.ts",
    source: _withBuilder({
      body: "({ twice(x) { const nested = y => y * x; return nested(2); } })",
    }),
    line: 2,
    target: "make",
  },
  {
    path: "typed-member.ts",
    source: _withBuilder({ body: "({ twice: (x: number): number => x * 2 })" }),
    line: 2,
    target: "make",
  },
  {
    path: "wrapped.ts",
    source:
      prefix +
      construction
        .replace("make(", "(make(")
        .replace(" });", " }) as Api) satisfies Api;"),
    line: 2,
    target: "make",
  },
  {
    path: "wrapped-builder.ts",
    source:
      prefix +
      construction.replace(
        "() => ({ twice: x => x * 2 })",
        "((() => ({ twice: x => x * 2 })) as Builder)",
      ),
    line: 2,
    target: "make",
  },
  {
    path: "static-key.ts",
    source: _withBuilder({
      body: "({ 'twice': x => x * 2 })",
      declarations: "",
      consumers: "MathOps.twice(2);\n",
    }),
    line: 2,
    target: "make",
  },
  {
    path: "member-reads.ts",
    source: `${prefix}${construction}MathOps.twice(2); const double = MathOps.twice;\n`,
    line: 2,
    target: "make",
  },
  {
    path: "export-list.ts",
    source: `${prefix}${construction.replace("export const", "const")}export { MathOps as Math };\n`,
    line: 2,
    target: "make",
  },
  {
    path: "unicode-crlf.ts",
    source: `${prefix.replace("\n", "\r\n")}// 🐈\r\n${construction.replace("\n", "\r\n")}`,
    line: 3,
    target: "make",
  },
  {
    path: "disable.ts",
    source: `${prefix}// oxlint-disable-next-line avandar/no-stateless-create-module -- Published API retains accessors\n${construction}${construction.replaceAll("MathOps", "Other")}`,
    line: 4,
    target: "make",
    last: true,
  },
];

const negatives = [
  ...OPTION_NEGATIVES.map((value, index) => {
    return {
      path: `option-${index}.ts`,
      source: prefix + construction.replace(options, value),
    };
  }),
  ...BUILDER_NEGATIVES.map(({ body, declarations }, index) => {
    return {
      path: `builder-${index}.ts`,
      source: _withBuilder({ body, declarations }),
    };
  }),
  ...CONSUMER_NEGATIVES.map((value, index) => {
    return {
      path: `consumer-${index}.ts`,
      source: `${prefix}${construction}${value}\n`,
    };
  }),
  {
    path: "wrong-module.ts",
    source: prefix.replace("@avandar/modules", "other") + construction,
  },
  {
    path: "type-binding.ts",
    source: prefix.replace("import {", "import type {") + construction,
  },
  {
    path: "type-specifier.ts",
    source:
      prefix.replace("{ createModule", "{ type createModule") + construction,
  },
  {
    path: "shadowed.ts",
    source: `${prefix}function local(make) { ${construction.replace("export ", "")}}\n`,
  },
  {
    path: "reassigned-import.ts",
    source: `${prefix}make = other;\n${construction}`,
  },
  {
    path: "optional-call.ts",
    source: prefix + construction.replace("make(", "make?.("),
  },
  {
    path: "dynamic-name.ts",
    source: prefix + construction.replace('"MathOps"', "name"),
  },
  {
    path: "extra-argument.ts",
    source: prefix + construction.replace(" });", " }, other);"),
  },
  {
    path: "chained.ts",
    source: prefix + construction.replace(");", ").mixin(layer);"),
  },
  {
    path: "mutable-module.ts",
    source: prefix + construction.replace("const", "let"),
  },
  {
    path: "multi-declarator.ts",
    source: prefix + construction.replace(");", "), other = 1;"),
  },
  {
    path: "destructured-module.ts",
    source: prefix + construction.replace("MathOps =", "{ twice } ="),
  },
  {
    path: "inline-module.ts",
    source: prefix + construction.replace("export const MathOps = ", ""),
  },
  {
    path: "public-query-session.ts",
    source: `${prefix}type ClientCache = Record<string, Client>;
export const PublicQuerySession = make("PublicQuerySession", {
  builder: () => {
    const clientCache: ClientCache = {};
    return {
      runQuery: async <RowObject>(params: Params): Promise<RowObject[]> => {
        const { client } = await getClient({ clientCache, ...params });
        return await client.runQuery<RowObject>({ rawSql: params.rawSql });
      },
    };
  },
}) satisfies PublicClient;
`,
  },
  {
    path: "workspace-query-session.ts",
    source: `${prefix}function createGetWorkspaceQetlClient() {
  const clientCache: Record<string, Client> = {};
  return async options => {
    const cacheKey = \`\${options.workspaceId}_\${options.userId}\`;
    if (clientCache[cacheKey]) return clientCache[cacheKey];
    const client = createClient(options);
    clientCache[cacheKey] = client;
    return client;
  };
}
export const WorkspaceQuerySession = make("WorkspaceQuerySession", {
  builder: () => {
    const getClient = createGetWorkspaceQetlClient();
    return {
      runQuery: async <RowObject>(params: Params): Promise<RowObject[]> => {
        const client = await getClient(params);
        return await client.runQuery<RowObject>(params);
      },
    };
  },
}) as WorkspaceClient;
`,
  },
];

/** Positive and negative fixtures for no-stateless-create-module. */
export const FIXTURES = [
  ...positives.map((fixture) => {
    return { ...fixture, reports: [`${fixture.line}: ${MESSAGE}`] };
  }),
  ...negatives.map((fixture) => {
    return {
      ...fixture,
      reports: [],
      target: undefined,
      last: false,
      line: undefined,
    };
  }),
];
