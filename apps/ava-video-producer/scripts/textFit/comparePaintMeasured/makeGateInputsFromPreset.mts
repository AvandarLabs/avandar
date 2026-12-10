import { GateRuntime } from "./GateRuntime.mts";
import type { StockPresetId } from "../../../src/stock/contracts/StockContract.types";
import type { GateInput } from "./comparePaintMeasured.types.mts";

/** A string or number found in an input, with the path that reaches it. */
type InputLeaf = { path: (string | number)[]; value: string | number };

const STRESS_LENGTHS = [10, 20, 40, 80];

function _listLeaves(
  options: Readonly<{ node: unknown; path?: (string | number)[] }>,
): InputLeaf[] {
  const { node, path = [] } = options;
  if (typeof node === "string" || typeof node === "number") {
    return [{ path, value: node }];
  }
  if (Array.isArray(node)) {
    return node.flatMap((child, index) => {
      return _listLeaves({ node: child, path: [...path, index] });
    });
  }
  if (node && typeof node === "object") {
    return Object.entries(node).flatMap(([key, child]) => {
      return _listLeaves({ node: child, path: [...path, key] });
    });
  }
  return [];
}

function _withLeafValue(
  options: Readonly<{
    input: unknown;
    path: readonly (string | number)[];
    value: string | number;
  }>,
): unknown {
  const { input, path, value } = options;
  const copy = structuredClone(input) as Record<string | number, unknown>;
  const parent = path.slice(0, -1).reduce((cursor, key) => {
    return cursor[key] as Record<string | number, unknown>;
  }, copy);
  parent[path[path.length - 1]] = value;
  return copy;
}

/** Oversized variants of one leaf: unbroken words, short words, big numbers. */
function _getStressInputs(
  options: Readonly<{ defaultInput: unknown; leaf: InputLeaf }>,
): GateInput[] {
  const { defaultInput, leaf } = options;
  const leafId = leaf.path.join(".");
  if (typeof leaf.value === "number") {
    return [
      {
        inputId: `${leafId}=x1000`,
        input: _withLeafValue({
          input: defaultInput,
          path: leaf.path,
          value: leaf.value * 1000,
        }),
        isShipped: false,
      },
    ];
  }
  return STRESS_LENGTHS.flatMap((length) => {
    const words = "Wide words "
      .repeat(Math.ceil(length / 11))
      .slice(0, length)
      .trim();
    return [
      { inputId: `${leafId}=W*${length}`, value: "W".repeat(length) },
      { inputId: `${leafId}=words*${length}`, value: words },
    ].map(({ inputId, value }) => {
      return {
        inputId,
        input: _withLeafValue({ input: defaultInput, path: leaf.path, value }),
        isShipped: false,
      };
    });
  });
}

/**
 * Every input the gate evaluates for one preset: its default input, each of
 * its fixtures, and stress mutations of every string and number in the
 * default input.
 */
export function makeGateInputsFromPreset(preset: StockPresetId): GateInput[] {
  const contract = GateRuntime.stockContracts[preset];
  const fixtures: ReadonlyArray<{ id: string; input: unknown }> =
    contract.fixtures ?? [];
  return [
    { inputId: "__default", input: contract.defaultInput, isShipped: true },
    ...fixtures.map((fixture) => {
      return { inputId: fixture.id, input: fixture.input, isShipped: true };
    }),
    ..._listLeaves({ node: contract.defaultInput }).flatMap((leaf) => {
      return _getStressInputs({ defaultInput: contract.defaultInput, leaf });
    }),
  ];
}
