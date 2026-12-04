import { expect, it } from "vitest";
import { isInAmbientContext } from "./ambientContext";

type FixtureNode = Readonly<{
  type: string;
  declare?: boolean;
  parent?: FixtureNode;
}>;

/** Builds a node whose ancestors are the given modules, outermost first. */
function _createNodeInModules(modules: readonly FixtureNode[]): FixtureNode {
  const parent = modules.reduce<FixtureNode | undefined>(
    (ancestor, module) => {
      return { ...module, parent: ancestor };
    },
    { type: "Program" },
  );
  return { type: "TSInterfaceDeclaration", parent };
}

it.each(["types.d.ts", "types.d.mts", "types.d.cts", "src/a/b.d.ts"])(
  "treats a node in the declaration file %s as ambient",
  (filename) => {
    expect(isInAmbientContext({ filename }, _createNodeInModules([]))).toBe(
      true,
    );
  },
);

it.each(["types.ts", "types.mts", "types.d.tsx", "d.ts.ts", "types.dts"])(
  "does not treat a top-level node in %s as ambient",
  (filename) => {
    expect(isInAmbientContext({ filename }, _createNodeInModules([]))).toBe(
      false,
    );
  },
);

it("treats a node nested in a declared module at any depth as ambient", () => {
  const node = _createNodeInModules([
    { type: "TSModuleDeclaration", declare: true },
    { type: "TSModuleBlock" },
    { type: "TSModuleDeclaration", declare: false },
  ]);
  expect(isInAmbientContext({ filename: "types.ts" }, node)).toBe(true);
});

it("does not treat a node in an undeclared namespace as ambient", () => {
  const node = _createNodeInModules([
    { type: "TSModuleDeclaration", declare: false },
    { type: "TSModuleBlock" },
  ]);
  expect(isInAmbientContext({ filename: "types.ts" }, node)).toBe(false);
});

it("does not treat a top-level node's own declare flag as ambient", () => {
  const node = { type: "ClassDeclaration", declare: true };
  expect(isInAmbientContext({ filename: "types.ts" }, node)).toBe(false);
});
