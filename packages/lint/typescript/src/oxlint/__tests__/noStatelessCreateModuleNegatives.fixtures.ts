/** Option-level negative fixtures for no-stateless-create-module. */
export const OPTION_NEGATIVES = [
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

/** Builder-level negative fixtures for no-stateless-create-module. */
export const BUILDER_NEGATIVES: Array<{
  body: string;
  declarations?: string;
}> = [
  { body: "({})" },
  { body: "({ ...other, twice: x => x * 2 })" },
  { body: "({ ['twice']: x => x * 2 })" },
  { body: "({ get twice() { return 2; } })" },
  { body: "({ twice: x => x * 2, twice: x => x * 3 })" },
  { body: "({ __proto__: null, twice: x => x * 2 })" },
  { body: "({ cache: {} })" },
  { body: "({ cache: [] })" },
  { body: "({ value: factory() })" },
  {
    body: "({ calc: x => unrelated(x) })",
    declarations: 'import { unrelated } from "other";\n',
  },
  { body: "({ calc: x => unresolved(x) })" },
  { body: "({ calc: x => x * factor })", declarations: "let factor = 2;\n" },
  {
    body: "({ calc: x => x * factor })",
    declarations: "const factor = 2; factor = 3;\n",
  },
  {
    body: "({ calc: x => x * factor.value })",
    declarations: "const factor = { value: 2 };\n",
  },
  {
    body: "({ alias })",
    declarations: "let alias = x => x * 2; alias = other;\n",
  },
  {
    body: "({ alias })",
    declarations: "const alias = x => x * 2; alias = other;\n",
  },
  {
    body: "({ calc: x => helper(x) })",
    declarations:
      "function helper(x) { return outer(x); }\nfunction outer(x) { return x * cache.factor; }\nconst cache = { factor: 2 };\n",
  },
  {
    body: "({ calc: x => helper(x) })",
    declarations:
      "let factor = 2;\nfunction helper(x) { return (() => x * factor)(); }\n",
  },
  {
    body: "({ helper })",
    declarations:
      "function helper(x) { return other(x); }\nfunction other(x) { return helper(x); }\n",
  },
  {
    body: "({ alias })",
    declarations: "const alias = other; const other = alias;\n",
  },
  { body: "({ recursive: function recur(x) { return recur(x); } })" },
  { body: "({ invoke(fn) { return fn(); } })" },
  { body: "({ twice(x) { return this.factor * x; } })" },
  { body: "({ twice(x) { return arguments[0] * 2; } })" },
  {
    body: "({ calc: x => helper.call(null, x) })",
    declarations: "function helper(x) { return x * 2; }\n",
  },
  { body: "({ calc: x => x.constructor })" },
  { body: "({ calc: ({ constructor }) => constructor })" },
  { body: "({ calc: x => { const local = local; return local; } })" },
  { body: "({ calc: x => { const nested = () => nested; return nested; } })" },
  {
    body: "({ calc: x => { let count = 0; const nested = () => ++count; return nested(); } })",
  },
  { body: "({ calc: x => x['value'] })" },
  { body: "({ calc: x => x?.value })" },
  {
    body: "({ calc: x => (factor = x) })",
    declarations: "const factor = 2;\n",
  },
  { body: "{ const cache = {}; return { read: k => cache[k] }; }" },
  { body: "{ const cache = []; return { read: () => cache }; }" },
  {
    body: "{ const read = makeCachedReader(); return { read }; }",
    declarations:
      "function makeCachedReader() { const cache = {}; return k => cache[k]; }\n",
  },
  { body: "{ let factor = 2; return { twice: x => x * factor }; }" },
  { body: "{ sync(); return { twice: x => x * 2 }; }" },
  {
    body: "{ if (condition) return { twice: x => x * 2 }; return { twice: x => x * 3 }; }",
  },
  { body: "{ const unused = {}; return { twice: x => x * 2 }; }" },
  {
    body: "({ helper })",
    declarations:
      "function helper(x) { const nested = () => cache.value; return nested(); }\nconst cache = { value: 1 };\n",
  },
  {
    body: "({ helper })",
    declarations:
      "function helper(x) { const nested = y => nested(y); return nested(x); }\n",
  },
  {
    body: "({ helper })",
    declarations:
      "function helper(x) { return nested(x); }\nfunction nested(x) { cache.value = x; return x; }\nconst cache = {};\n",
  },
  ...["getModuleName", "getState", "setState", "set", "mixin"].map((key) => {
    return { body: `({ ${key}: x => x * 2 })` };
  }),
];

/** Consumer-level negative fixtures for no-stateless-create-module. */
export const CONSUMER_NEGATIVES = [
  "MathOps.mixin(layer);",
  "MathOps.getModuleName();",
  "MathOps.getState();",
  "MathOps.setState({});",
  "MathOps.set('count', 1);",
  "MathOps.getCount();",
  "MathOps.other;",
  "MathOps['twice'];",
  "MathOps?.twice(2);",
  "MathOps.twice = other;",
  "delete MathOps.twice;",
  "MathOps.twice++;",
  "({ value: MathOps.twice } = other);",
  "const alias = MathOps;",
  "const { twice } = MathOps;",
  "use(MathOps);",
  "const merged = { ...MathOps };",
  "const list = [MathOps];",
  "function get() { return MathOps; }",
  "Reflect.get(MathOps, 'getModuleName');",
  "MathOps = other;",
  "eval('MathOps.getModuleName()');",
  "type Contract = typeof MathOps;",
  "type Generated = typeof MathOps.getModuleName;",
  "\\u0065val('MathOps.getModuleName()');",
];
