import { expect } from "vitest";
import { createAppStateManager } from "@/lib/utils/state/createAppStateManager/createAppStateManager";
import { renderHook } from "@/test-utils";
import type { ReactNode } from "react";

export type CounterState = {
  count: number;
  label: string;
};

export const counterInitialState: CounterState = {
  count: 0,
  label: "initial",
};

export const counterDefaultState: CounterState = {
  count: -1,
  label: "default-outside-provider",
};

const counterActions = {
  setCount: (state: CounterState, count: number) => {
    return { ...state, count };
  },
  setLabel: (state: CounterState, label: string) => {
    return { ...state, label };
  },
  increment: (state: CounterState) => {
    return { ...state, count: state.count + 1 };
  },
  merge: (state: CounterState, patch: Partial<CounterState>) => {
    return { ...state, ...patch };
  },
};

/** Builds a test counter app state manager without defaultState. */
export function createCounterManager(): ReturnType<
  typeof createAppStateManager<CounterState, typeof counterActions>
> {
  return createAppStateManager({
    name: "Counter",
    initialState: counterInitialState,
    actions: counterActions,
  });
}

/** Builds a test counter app state manager with defaultState. */
export function createCounterManagerWithDefaultState(): ReturnType<
  typeof createAppStateManager<CounterState, typeof counterActions>
> {
  return createAppStateManager({
    name: "CounterWithDefault",
    initialState: counterInitialState,
    defaultState: counterDefaultState,
    actions: counterActions,
  });
}

/** Asserts that dispatching outside a Provider throws the expected message. */
export function expectDispatchOutsideProviderError(
  action: () => void,
  managerName: string,
  actionName: string,
): void {
  expect(action).toThrow(
    `Dispatch cannot be called for action "${actionName}" outside of a <${managerName}.Provider>`,
  );
}

type CounterProviderProps = {
  children?: ReactNode;
  initialStateOverrides?: CounterState;
};

type CounterHookSnapshot = {
  state: CounterState;
  dispatch: ReturnType<ReturnType<typeof createCounterManager>["useDispatch"]>;
  context: ReturnType<ReturnType<typeof createCounterManager>["useContext"]>;
};

/**
 * Renders state, dispatch, and context hooks inside a
 * `CounterManager.Provider`.
 */
export function renderCounterHooks(
  providerProps: CounterProviderProps = {},
): ReturnType<typeof renderHook<CounterHookSnapshot, unknown>> & {
  CounterManager: ReturnType<typeof createCounterManager>;
} {
  const CounterManager = createCounterManager();

  return {
    CounterManager,
    ...renderHook(
      () => {
        return {
          state: CounterManager.useState(),
          dispatch: CounterManager.useDispatch(),
          context: CounterManager.useContext(),
        };
      },
      {
        wrapper: ({ children }) => {
          return (
            <CounterManager.Provider {...providerProps}>
              {children}
            </CounterManager.Provider>
          );
        },
      },
    ),
  };
}
