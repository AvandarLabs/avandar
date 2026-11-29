/**
 * Vitest custom matcher checking whether two arrays contain the same members
 * regardless of element order.
 *
 * Registered in `tests/vitest.setup.ts` and `tests/vitest.executed.setup.ts`
 * so both jsdom and executed Node test suites share one matcher definition.
 */
export function expectToHaveSameMembers(
  // oxlint-disable-next-line typescript/no-explicit-any
  received: readonly any[],
  // oxlint-disable-next-line typescript/no-explicit-any
  expected: readonly any[],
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
  if (pass) {
    return {
      message: () => {
        return `expected [${received}] not to have the same members as [${expected}]`;
      },
      pass: true,
    };
  }

  return {
    message: () => {
      return `expected [${received}] to have the same members as [${expected}]`;
    },
    pass: false,
  };
}

type CustomMatchers<R = unknown> = {
  /**
   * Matcher to check if two arrays have the same members, where order does
   * not matter.
   */
  // oxlint-disable-next-line typescript/no-explicit-any
  toHaveSameMembers(expected: readonly any[]): R;
};

declare module "vitest" {
  /* oxlint-disable typescript/no-empty-object-type */
  /* oxlint-disable typescript/no-explicit-any */
  interface Matchers<T = any> extends CustomMatchers<T> {}
  /* oxlint-enable typescript/no-empty-object-type */
  /* oxlint-enable typescript/no-explicit-any */
}
