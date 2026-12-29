import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

/*
 * ESLint's default parser reads JavaScript only, so it cannot parse an
 * `interface`. The TypeScript cases for this rule run under the root
 * configuration in `nativeGuidedRules.integration.test.ts`. This file pins
 * the rule's message and metadata, and that JavaScript is never reported.
 */

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The index is an @oxlint/plugins Plugin, which TypeScript cannot
       relate to ESLint's Plugin type. ESLint's Linter accepts its rules. */
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    rules: { "avandar/object-type-style": "error" as const },
  },
];

const EXPECTED_MESSAGE: string = [
  "avlint-ts-024: Declare object types with `type`, not `interface`.",
  "This interface is not ambient, uses no polymorphic `this` type and no",
  "class in this file implements it. Rewrite it as a type alias, or keep it",
  "with a reasoned disable when it must merge with another declaration.",
  "See packages/lint/docs/rules/object-type-style.md.",
].join(" ");

/* oxlint-disable-next-line avandar/no-double-assertion --
   The index is an @oxlint/plugins Plugin, which TypeScript cannot
   relate to ESLint's Plugin type. ESLint's Linter accepts its rules. */
const ruleMeta = (plugin as unknown as ESLint.Plugin).rules?.[
  "object-type-style"
]?.meta;

it("prints the guided message", () => {
  expect(ruleMeta?.messages).toEqual({
    interfaceDeclaration: EXPECTED_MESSAGE,
  });
});

it("links the rule page", () => {
  expect(ruleMeta?.docs?.url).toBe(
    "https://github.com/AvandarLabs/avandar/blob/develop/packages/lint/docs/rules/object-type-style.md",
  );
});

it("reports nothing in JavaScript, which cannot declare an interface", () => {
  const source = [
    "const point = { x: 1 };",
    "class Store {",
    "  read() {",
    "    return this;",
    "  }",
    "}",
    "console.log(point, Store);",
  ].join("\n");
  expect(LinterInstance.verify(source, config)).toEqual([]);
});
