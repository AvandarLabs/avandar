/**
 * Vitest custom matcher checking whether two arrays contain the same members
 * regardless of element order.
 *
 * Registered via `expect.extend` in the jsdom and executed Node Vitest setups
 * so both suites share one matcher definition.
 */
export function expectToHaveSameMembers(
  received: readonly unknown[],
  expected: readonly unknown[],
): { message: () => string; pass: boolean } {
  const pass =
    Array.isArray(received) &&
    Array.isArray(expected) &&
    received.length === expected.length &&
    expected.every((expectedItem) => {
      return received.includes(expectedItem);
    }) &&
    received.every((receivedItem) => {
      return expected.includes(receivedItem);
    });

  return {
    message: () => {
      return pass
        ? `expected [${received}] not to have the same members as [${expected}]`
        : `expected [${received}] to have the same members as [${expected}]`;
    },
    pass,
  };
}

type CustomMatchers<R = unknown> = {
  /**
   * Matcher to check if two arrays have the same members, where order does
   * not matter.
   */
  toHaveSameMembers(expected: readonly unknown[]): R;
};

declare module "vitest" {
  /* oxlint-disable typescript/no-empty-object-type */
  /* oxlint-disable typescript/no-explicit-any --
     Module augmentation must repeat vitest's `Matchers<T = any>` */
  interface Matchers<T = any> extends CustomMatchers<T> {}
  /* oxlint-enable typescript/no-empty-object-type */
  /* oxlint-enable typescript/no-explicit-any */
}
