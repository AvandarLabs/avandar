import { describe, expect, it } from "vitest";
import {
  counterDefaultState,
  createCounterManager,
  createCounterManagerWithDefaultState,
  expectDispatchOutsideProviderError,
} from "@/lib/utils/state/createAppStateManager/__tests__/createAppStateManager.fixtures";
import { renderHook } from "@/test-utils";

describe("createAppStateManager: hooks outside Provider", () => {
  describe("without defaultState", () => {
    it("throws from useState with the manager name in the message", () => {
      const CounterManager = createCounterManager();

      expect(() => {
        renderHook(() => {
          return CounterManager.useState();
        });
      }).toThrow(
        "Counter.useState() must be called within a <Counter.Provider>",
      );
    });

    it("throws from useDispatch with the manager name in the message", () => {
      const CounterManager = createCounterManager();

      expect(() => {
        renderHook(() => {
          return CounterManager.useDispatch();
        });
      }).toThrow(
        "Counter.useDispatch() must be called within a <Counter.Provider>",
      );
    });

    it("throws from useContext with the manager name in the message", () => {
      const CounterManager = createCounterManager();

      expect(() => {
        renderHook(() => {
          return CounterManager.useContext();
        });
      }).toThrow(
        "Counter.useContext() must be called within a <Counter.Provider>",
      );
    });
  });

  describe("with defaultState", () => {
    const managerName = "CounterWithDefault";

    it("useState returns defaultState without throwing", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result } = renderHook(() => {
        return CounterManager.useState();
      });

      expect(result.current).toEqual(counterDefaultState);
    });

    it("useDispatch returns a dispatch object without throwing", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result } = renderHook(() => {
        return CounterManager.useDispatch();
      });

      expect(result.current).toEqual(
        expect.objectContaining({
          setCount: expect.any(Function),
          setLabel: expect.any(Function),
          increment: expect.any(Function),
          merge: expect.any(Function),
        }),
      );
    });

    it("useDispatch throws when calling a payload-free action", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result } = renderHook(() => {
        return CounterManager.useDispatch();
      });

      expectDispatchOutsideProviderError(
        () => {
          result.current.increment();
        },
        managerName,
        "increment",
      );
    });

    it("useDispatch throws when calling an action with a payload", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result } = renderHook(() => {
        return CounterManager.useDispatch();
      });

      expectDispatchOutsideProviderError(
        () => {
          result.current.setCount(42);
        },
        managerName,
        "setCount",
      );
      expectDispatchOutsideProviderError(
        () => {
          result.current.merge({ label: "outside" });
        },
        managerName,
        "merge",
      );
    });

    it("useContext returns defaultState without throwing", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result } = renderHook(() => {
        return CounterManager.useContext();
      });

      const [state] = result.current;
      expect(state).toEqual(counterDefaultState);
    });

    it("useContext dispatch throws for every action", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result } = renderHook(() => {
        return CounterManager.useContext();
      });

      const [, dispatch] = result.current;

      expectDispatchOutsideProviderError(
        () => {
          dispatch.increment();
        },
        managerName,
        "increment",
      );
      expectDispatchOutsideProviderError(
        () => {
          dispatch.setCount(1);
        },
        managerName,
        "setCount",
      );
      expectDispatchOutsideProviderError(
        () => {
          dispatch.setLabel("outside");
        },
        managerName,
        "setLabel",
      );
      expectDispatchOutsideProviderError(
        () => {
          dispatch.merge({ count: 9 });
        },
        managerName,
        "merge",
      );
    });

    it("does not mutate defaultState when outside-provider dispatch throws", () => {
      const CounterManager = createCounterManagerWithDefaultState();

      const { result: stateResult } = renderHook(() => {
        return CounterManager.useState();
      });
      const { result: dispatchResult } = renderHook(() => {
        return CounterManager.useDispatch();
      });

      expect(() => {
        dispatchResult.current.increment();
      }).toThrow();

      expect(stateResult.current).toEqual(counterDefaultState);
    });
  });
});
