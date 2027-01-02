import { expect, it } from "vitest";
import { describeRuleFixtures, lintGuidedFixtures } from "./OxlintRuleTestHelpers";

const ruleName = "no-stateless-create-module";
const message = "avlint-ts-036: Use plain objects for stateless modules. This builder returns only functions or constants without state or mixins. Check generated API consumers before replacing the module with an object. See packages/lint/docs/rules/no-stateless-create-module.md.";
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
  { path: "direct.ts", source: 'import { createModule } from "@avandar/modules";\n' + construction.replace("make(", "createModule("), line: 2, target: "createModule" },
  { path: "constant.ts", source: _withBuilder({ body: "({ version: 2, label: 'math', active: true, none: null })" }), line: 2, target: "make" },
  { path: "other-primitives.ts", source: _withBuilder({ body: "({ signed: -2, large: 2n, label: `math` })" }), line: 2, target: "make" },
  { path: "empty-state.ts", source: prefix + construction.replace(options, "{ state: {}, builder: () => ({ twice: x => x * 2 }) }"), line: 2, target: "make" },
  { path: "method.ts", source: _withBuilder({ body: "({ twice(x: number) { return x * 2; } })" }), line: 2, target: "make" },
  { path: "function-expression.ts", source: prefix + construction.replace("() => ({ twice: x => x * 2 })", "function () { return { twice: function (x) { return x * 2; } }; }"), line: 2, target: "make" },
  { path: "primitive-alias.ts", source: _withBuilder({ body: "({ factor, twice: x => x * factor })", declarations: "const base = 2; const factor = base;\n" }), line: 3, target: "make" },
  { path: "helper-alias.ts", source: _withBuilder({ body: "({ alias, twice: x => alias(x) })", declarations: "function double(x: number) { return x * 2; }\nconst alias = double;\n" }), line: 4, target: "make" },
  { path: "helper-in-builder.ts", source: _withBuilder({ body: "{ const factor = 2; const twice = x => x * factor; return { twice, factor }; }" }), line: 2, target: "make" },
  { path: "transitive-pure.ts", source: _withBuilder({ body: "({ twice })", declarations: "const factor = 2;\nfunction scale(x) { return x * factor; }\nconst twice = x => scale(x);\n" }), line: 5, target: "make" },
  { path: "invocation-local.ts", source: _withBuilder({ body: "({ twice(x) { const value = { result: x * 2 }; return value.result; } })" }), line: 2, target: "make" },
  { path: "nested-function.ts", source: _withBuilder({ body: "({ twice(x) { const nested = y => y * x; return nested(2); } })" }), line: 2, target: "make" },
  { path: "typed-member.ts", source: _withBuilder({ body: "({ twice: (x: number): number => x * 2 })" }), line: 2, target: "make" },
  { path: "wrapped.ts", source: prefix + construction.replace("make(", "(make(").replace(" });", " }) as Api) satisfies Api;"), line: 2, target: "make" },
  { path: "wrapped-builder.ts", source: prefix + construction.replace("() => ({ twice: x => x * 2 })", "((() => ({ twice: x => x * 2 })) as Builder)"), line: 2, target: "make" },
  { path: "static-key.ts", source: _withBuilder({ body: "({ 'twice': x => x * 2 })", declarations: "", consumers: "MathOps.twice(2);\n" }), line: 2, target: "make" },
  { path: "member-reads.ts", source: prefix + construction + "MathOps.twice(2); const double = MathOps.twice;\n", line: 2, target: "make" },
  { path: "export-list.ts", source: prefix + construction.replace("export const", "const") + "export { MathOps as Math };\n", line: 2, target: "make" },
  { path: "unicode-crlf.ts", source: prefix.replace("\n", "\r\n") + "// 🐈\r\n" + construction.replace("\n", "\r\n"), line: 3, target: "make" },
  { path: "disable.ts", source: prefix + "// oxlint-disable-next-line avandar/no-stateless-create-module -- Published API retains accessors\n" + construction + construction.replaceAll("MathOps", "Other"), line: 4, target: "make", last: true },
];

const optionNegatives = [
  "{ state: { count: 0 }, builder: () => ({ twice: x => x * 2 }) }",
  "{ state: stateValue, builder: () => ({ twice: x => x * 2 }) }",
  "{ extra: true, builder: () => ({ twice: x => x * 2 }) }",
  "{ ...other, builder: () => ({ twice: x => x * 2 }) }",
  "{ ['builder']: () => ({ twice: x => x * 2 }) }",
  "{ builder: () => ({ twice: x => x * 2 }), builder: () => ({ twice: x => x * 2 }) }",
  "{ get builder() { return () => ({ twice: x => x * 2 }); } }",
  "{ builder: module => ({ twice: x => x * 2 }) }",
  "{ builder: async () => ({ twice: x => x * 2 }) }",
  "{ builder: function* () { return { twice: x => x * 2 }; } }",
  "{}",
  "unknownOptions",
];

const builderNegatives: Array<{ body: string; declarations?: string }> = [
  { body: "({})" },
  { body: "({ ...other, twice: x => x * 2 })" },
  { body: "({ ['twice']: x => x * 2 })" },
  { body: "({ get twice() { return 2; } })" },
  { body: "({ twice: x => x * 2, twice: x => x * 3 })" },
  { body: "({ __proto__: null, twice: x => x * 2 })" },
  { body: "({ cache: {} })" },
  { body: "({ cache: [] })" },
  { body: "({ value: factory() })" },
  { body: "({ calc: x => unrelated(x) })", declarations: 'import { unrelated } from "other";\n' },
  { body: "({ calc: x => unresolved(x) })" },
  { body: "({ calc: x => x * factor })", declarations: "let factor = 2;\n" },
  { body: "({ calc: x => x * factor })", declarations: "const factor = 2; factor = 3;\n" },
  { body: "({ calc: x => x * factor.value })", declarations: "const factor = { value: 2 };\n" },
  { body: "({ alias })", declarations: "let alias = x => x * 2; alias = other;\n" },
  { body: "({ alias })", declarations: "const alias = x => x * 2; alias = other;\n" },
  { body: "({ calc: x => helper(x) })", declarations: "function helper(x) { return outer(x); }\nfunction outer(x) { return x * cache.factor; }\nconst cache = { factor: 2 };\n" },
  { body: "({ calc: x => helper(x) })", declarations: "let factor = 2;\nfunction helper(x) { return (() => x * factor)(); }\n" },
  { body: "({ helper })", declarations: "function helper(x) { return other(x); }\nfunction other(x) { return helper(x); }\n" },
  { body: "({ alias })", declarations: "const alias = other; const other = alias;\n" },
  { body: "({ recursive: function recur(x) { return recur(x); } })" },
  { body: "({ invoke(fn) { return fn(); } })" },
  { body: "({ twice(x) { return this.factor * x; } })" },
  { body: "({ twice(x) { return arguments[0] * 2; } })" },
  { body: "({ calc: x => helper.call(null, x) })", declarations: "function helper(x) { return x * 2; }\n" },
  { body: "({ calc: x => x.constructor })" },
  { body: "({ calc: ({ constructor }) => constructor })" },
  { body: "({ calc: x => { const local = local; return local; } })" },
  { body: "({ calc: x => { const nested = () => nested; return nested; } })" },
  { body: "({ calc: x => { let count = 0; const nested = () => ++count; return nested(); } })" },
  { body: "({ calc: x => x['value'] })" },
  { body: "({ calc: x => x?.value })" },
  { body: "({ calc: x => (factor = x) })", declarations: "const factor = 2;\n" },
  { body: "{ const cache = {}; return { read: k => cache[k] }; }" },
  { body: "{ const cache = []; return { read: () => cache }; }" },
  { body: "{ const read = makeCachedReader(); return { read }; }", declarations: "function makeCachedReader() { const cache = {}; return k => cache[k]; }\n" },
  { body: "{ let factor = 2; return { twice: x => x * factor }; }" },
  { body: "{ sync(); return { twice: x => x * 2 }; }" },
  { body: "{ if (condition) return { twice: x => x * 2 }; return { twice: x => x * 3 }; }" },
  { body: "{ const unused = {}; return { twice: x => x * 2 }; }" },
  { body: "({ helper })", declarations: "function helper(x) { const nested = () => cache.value; return nested(); }\nconst cache = { value: 1 };\n" },
  { body: "({ helper })", declarations: "function helper(x) { const nested = y => nested(y); return nested(x); }\n" },
  { body: "({ helper })", declarations: "function helper(x) { return nested(x); }\nfunction nested(x) { cache.value = x; return x; }\nconst cache = {};\n" },
  ...["getModuleName", "getState", "setState", "set", "mixin"].map(key => {return { body: `({ ${key}: x => x * 2 })` }}),
];

const consumerNegatives = [
  "MathOps.mixin(layer);", "MathOps.getModuleName();", "MathOps.getState();", "MathOps.setState({});",
  "MathOps.set('count', 1);", "MathOps.getCount();", "MathOps.other;", "MathOps['twice'];",
  "MathOps?.twice(2);", "MathOps.twice = other;", "delete MathOps.twice;", "MathOps.twice++;",
  "({ value: MathOps.twice } = other);", "const alias = MathOps;", "const { twice } = MathOps;",
  "use(MathOps);", "const merged = { ...MathOps };", "const list = [MathOps];",
  "function get() { return MathOps; }", "Reflect.get(MathOps, 'getModuleName');",
  "MathOps = other;", "eval('MathOps.getModuleName()');",
  "type Contract = typeof MathOps;", "type Generated = typeof MathOps.getModuleName;",
  "\\u0065val('MathOps.getModuleName()');",
];

const negatives = [
  ...optionNegatives.map((value, index) => {return { path: `option-${index}.ts`, source: prefix + construction.replace(options, value) }}),
  ...builderNegatives.map(({ body, declarations }, index) => {return { path: `builder-${index}.ts`, source: _withBuilder({ body, declarations }) }}),
  ...consumerNegatives.map((value, index) => {return { path: `consumer-${index}.ts`, source: prefix + construction + value + "\n" }}),
  { path: "wrong-module.ts", source: prefix.replace("@avandar/modules", "other") + construction },
  { path: "type-binding.ts", source: prefix.replace("import {", "import type {") + construction },
  { path: "type-specifier.ts", source: prefix.replace("{ createModule", "{ type createModule") + construction },
  { path: "shadowed.ts", source: prefix + "function local(make) { " + construction.replace("export ", "") + "}\n" },
  { path: "reassigned-import.ts", source: prefix + "make = other;\n" + construction },
  { path: "optional-call.ts", source: prefix + construction.replace("make(", "make?.(") },
  { path: "dynamic-name.ts", source: prefix + construction.replace('"MathOps"', "name") },
  { path: "extra-argument.ts", source: prefix + construction.replace(" });", " }, other);") },
  { path: "chained.ts", source: prefix + construction.replace(");", ").mixin(layer);") },
  { path: "mutable-module.ts", source: prefix + construction.replace("const", "let") },
  { path: "multi-declarator.ts", source: prefix + construction.replace(");", "), other = 1;") },
  { path: "destructured-module.ts", source: prefix + construction.replace("MathOps =", "{ twice } =") },
  { path: "inline-module.ts", source: prefix + construction.replace("export const MathOps = ", "") },
  { path: "public-query-session.ts", source: prefix + `type ClientCache = Record<string, Client>;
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
` },
  { path: "workspace-query-session.ts", source: prefix + `function createGetWorkspaceQetlClient() {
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
` },
];

const fixtures = [
  ...positives.map((fixture) => {
    return { ...fixture, reports: [`${fixture.line}: ${message}`] };
  }),
  ...negatives.map((fixture) => {
    return {
      ...fixture, reports: [], target: undefined, last: false, line: undefined,
    };
  }),
];

let guidedPasses: ReturnType<typeof lintGuidedFixtures> | undefined;
const getGuidedPasses = () => {
  return guidedPasses ??= lintGuidedFixtures({ ruleName, fixtures });
};

describeRuleFixtures({
  ruleName, pageName: ruleName, fixtures, guidedPasses: getGuidedPasses,
});

it("reports exact callee spans without changing sources in any fix mode", async () => {
  (await getGuidedPasses()).forEach(({ output, sources }) => {
    expect(output.diagnostics.filter((diagnostic) => {
      return diagnostic.code !== `avandar(${ruleName})`;
    })).toEqual([]);
    fixtures.forEach((fixture) => {
      const reports = output.diagnostics.filter((diagnostic) => {
        return diagnostic.filename === fixture.path;
      });
      expect(sources.get(fixture.path)).toEqual(Buffer.from(fixture.source));
      expect(reports, fixture.path).toHaveLength(fixture.target ? 1 : 0);
      if (!fixture.target) {
        return;
      }
      const diagnostic = reports[0]!;
      const start = (fixture.last ? fixture.source.lastIndexOf(`${fixture.target}("`) : fixture.source.indexOf(`${fixture.target}("`));
      expect(diagnostic.code).toBe(`avandar(${ruleName})`);
      expect(diagnostic.severity).toBe("error");
      expect(diagnostic.message).toBe(message);
      expect(diagnostic.labels[0]?.span).toMatchObject({
        offset: Buffer.byteLength(fixture.source.slice(0, start)),
        length: Buffer.byteLength(fixture.target),
        line: fixture.line,
      });
      if (fixture.path === "alias.ts") {
        expect(diagnostic.labels[0]?.span.column).toBe(24);
      }
      const span = diagnostic.labels[0]!.span;
      expect(Buffer.from(fixture.source)
        .subarray(span.offset, span.offset + span.length).toString()
      ).toBe(fixture.target);
    });
  });
});
