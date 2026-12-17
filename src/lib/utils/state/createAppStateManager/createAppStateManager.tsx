import { assertIsDefined, objectKeys, objectValuesMap } from "@avandar/utils";
import { createContext, useContext, useMemo, useReducer } from "react";

type GenericActionRegistry<State> = Record<
  string,
  /* oxlint-disable-next-line typescript/no-explicit-any --
     Each action takes its own payload type; parameters are contravariant */
  (state: State, payload: any) => State
>;

/* oxlint-disable-next-line typescript/no-explicit-any --
   Accepts an action registry for any state type */
type ActionFunctionRecord<ActionRegistry extends GenericActionRegistry<any>> = {
  [ActionType in keyof ActionRegistry]: Parameters<
    ActionRegistry[ActionType]
  >["length"] extends 0 | 1
    ? () => void
    : (payload: Parameters<ActionRegistry[ActionType]>[1]) => void;
};

type AppStateContextTuple<
  State,
  ActionRegistry extends GenericActionRegistry<State>,
> = readonly [
  state: State,

  /**
   * Record of action types and their action functions
   *
   * @example
   * const [state, dispatch] = MyAppState.useContext();
   * dispatch.setName("John Doe");
   *
   */
  dispatch: ActionFunctionRecord<ActionRegistry>,
];

/**
 * A manager for an application's state. Holds the Provider component and a
 * hook to access the state and dispatch functions.
 */
type AppStateManager<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
> = {
  /**
   * A `use` hook which returns a tuple of the state and a record of dispatch
   * functions.
   */
  useContext: () => AppStateContextTuple<State, ActionRegistry>;

  /** A `useState` hook which returns the current state. */
  useState: () => State;

  /** A `useDispatch` hook which returns the app state's dispatch functions. */
  useDispatch: () => AppStateContextTuple<State, ActionRegistry>[1];

  /**
   * A `Provider` component which provides the state and dispatch functions
   * to the downstream component hierarchy.
   */
  Provider: React.FC<{
    children: React.ReactNode;
    /**
     * Shallow-merged onto the manager's `initialState` when this Provider
     * mounts. Only used when the manager was created with `initialState`
     * (not `initArg` / `initFn`). Keys from this object win over the manager's
     * `initialState`.
     *
     * This is a useful way to dynamically override the initial state based on
     * other values that were not available when the state manager was created.
     */
    initialStateOverrides?: State;
    /**
     * Shallow-merged onto the manager's `initArg` before `initFn` runs when
     * this Provider mounts. Only used when the manager was created with
     * `initArg` and `initFn` (not `initialState`). Later keys from this
     * object win over the manager's `initArg`.
     *
     * This is a useful way to dynamically override the initArg based on other
     * values that were not available when the state manager was created.
     */
    initArgOverrides?: InitArg;
  }>;
};

/* oxlint-disable-next-line typescript/no-explicit-any --
   Accepts an action registry for any state type */
type ActionPayload<ActionRegistry extends GenericActionRegistry<any>> =
  Parameters<ActionRegistry[keyof ActionRegistry]>[1];

type CreateAppStateOptions<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
> = {
  name: string;
  initialState?: State;
  defaultState?: State | undefined;
  initArg?: InitArg;
  initFn?: (initArg: InitArg) => State;
  actions: ActionRegistry;
};

type CreateAppStateManagerWithInitFnOptions<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
> = {
  name: string;
  initArg: InitArg;
  initFn: (initArg: InitArg) => State;
  defaultState?: State | undefined;
  actions: ActionRegistry;
};

function _createDefaultActions<
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>({
  actions,
  name,
}: {
  actions: ActionRegistry;
  name: string;
}): ActionFunctionRecord<ActionRegistry> {
  return objectValuesMap(actions, (_handler, actionKey) => {
    return () => {
      throw new Error(
        `Dispatch cannot be called for action "${String(actionKey)}" outside of a <${name}.Provider>`,
      );
    };
  }) as ActionFunctionRecord<ActionRegistry>;
}

function _createAppStateReducer<
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>(actions: ActionRegistry) {
  return (
    state: State,
    action: {
      type: keyof ActionRegistry;
      payload: ActionPayload<ActionRegistry>;
    },
  ): State => {
    const { type, payload } = action;
    const actionFn = actions[type];
    assertIsDefined(
      actionFn,
      `No reducer function found for action type: ${String(type)}`,
    );
    return actionFn(state, payload);
  };
}

type CreateAppStateProviderOptions<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
> = {
  AppStateContext: React.Context<
    AppStateContextTuple<State, ActionRegistry> | undefined
  >;
  reducer: ReturnType<typeof _createAppStateReducer<State, ActionRegistry>>;
  actionTypes: Array<keyof ActionRegistry>;
  initialState: State | undefined;
  initArg: InitArg | undefined;
  initFn: ((initArg: InitArg) => State) | undefined;
};

function _buildDispatchRecord<
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>({
  actionTypes,
  dispatch,
}: {
  actionTypes: ReadonlyArray<keyof ActionRegistry>;
  dispatch: (action: {
    type: keyof ActionRegistry;
    payload: ActionPayload<ActionRegistry>;
  }) => void;
}): ActionFunctionRecord<ActionRegistry> {
  const fnRecord = {} as Record<
    keyof ActionRegistry,
    (payload: ActionPayload<ActionRegistry>) => void
  >;
  actionTypes.forEach((actionType) => {
    fnRecord[actionType] = (payload) => {
      dispatch({ type: actionType, payload });
    };
  });
  return fnRecord as ActionFunctionRecord<ActionRegistry>;
}

function _createAppStateProvider<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>(
  options: CreateAppStateProviderOptions<InitArg, State, ActionRegistry>,
): AppStateManager<InitArg, State, ActionRegistry>["Provider"] {
  const { AppStateContext, reducer, actionTypes, initialState } = options;
  return ({ children, initialStateOverrides, initArgOverrides }) => {
    const reducerInitialState =
      initialState !== undefined
        ? { ...initialState, ...initialStateOverrides }
        : { ...options.initArg, ...initArgOverrides };
    const reducerInitFn =
      initialState !== undefined ? undefined : options.initFn;
    const [state, dispatch] = useReducer(
      reducer,
      /* oxlint-disable-next-line typescript/no-explicit-any --
         The initial value is a `State` or an `InitArg`, by branch */
      reducerInitialState as any,
      /* oxlint-disable-next-line typescript/no-explicit-any --
         `useReducer` has no overload whose `init` may be undefined */
      reducerInitFn as any,
    );
    const appDispatch = useMemo(() => {
      return _buildDispatchRecord<State, ActionRegistry>({
        actionTypes,
        dispatch,
      });
    }, [dispatch]);
    const context = useMemo(() => {
      return [state, appDispatch] as const;
    }, [state, appDispatch]);
    return (
      <AppStateContext.Provider value={context}>
        {children}
      </AppStateContext.Provider>
    );
  };
}

function useAppStateContext<
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>({
  AppStateContext,
  name,
  hookName,
}: {
  AppStateContext: React.Context<
    AppStateContextTuple<State, ActionRegistry> | undefined
  >;
  name: string;
  hookName: string;
}): AppStateContextTuple<State, ActionRegistry> {
  const context = useContext(AppStateContext);
  assertIsDefined(
    context,
    `${name}.${hookName}() must be called within a <${name}.Provider>`,
  );
  return context;
}

/**
 * Creates an app state manager.
 *
 * @example
 * // Create the state manager
 * type MyAppState = {
 *   count: number;
 * };
 *
 * const initialState: MyAppState = {
 *   count: 0,
 * };
 *
 * const MyAppStateManager = createAppStateManager({
 *   name: "MyApp",
 *   initialState,
 *   actions: {
 *     setCount: (state: MyAppState, count: number) => {
 *       return { ...state, count };
 *     },
 *   },
 * });
 *
 * @example
 * // Wrap your app in the Provider
 * <MyAppStateManager.Provider>
 *   <MyAppContent />
 * </MyAppStateManager.Provider>
 *
 * @example
 * // Use the app dispatch
 * const dispatch = MyAppStateManager.useDispatch();
 * dispatch.setCount(1);
 *
 * // Use the app state
 * const state = MyAppStateManager.useState();
 *
 * // Use state and dispatch in a single call
 * const [state, dispatch] = MyAppStateManager.useContext();
 *
 * @param name - The name of the app state manager.
 * @param initialState - The initial state of the app state manager.
 * @param defaultState - The default state returned if `Manager.useState()` is
 *   called outside of a `<Provider>` tree. If `defaultState` is `undefined`
 *   then `Manager.useState()` will throw an error if called outside of a
 *   <Provider> tree.
 *   **NOTE**: Regardless of the value of `defaultState`, all actions in the
 *   dispatch will throw errors if called outside of a <Provider> tree.
 * @param initArg - The initial argument passed to the `initFn`. If
 *   `initialState` is provided then this will be ignored.
 * @param initFn - The function used to initialize the state, using` initArg`
 *   as its argument. If `initialState` is present then `initFn` is ignored.
 * @param actions - The actions of the app state manager.
 * @returns The app state manager.
 */
export function createAppStateManager<
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>(options: {
  name: string;
  initialState: State;
  defaultState?: State | undefined;
  actions: ActionRegistry;
}): AppStateManager<undefined, State, ActionRegistry>;
export function createAppStateManager<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>(
  options: CreateAppStateManagerWithInitFnOptions<
    InitArg,
    State,
    ActionRegistry
  >,
): AppStateManager<InitArg, State, ActionRegistry>;
export function createAppStateManager<
  InitArg,
  State,
  ActionRegistry extends GenericActionRegistry<State>,
>(
  options: CreateAppStateOptions<InitArg, State, ActionRegistry>,
): AppStateManager<InitArg, State, ActionRegistry> {
  const { name, initialState, defaultState, initArg, initFn, actions } =
    options;
  // Default action registry filled with error-throwing functions, used if the
  // manager is used outside of a <Provider> tree.
  const defaultActions = _createDefaultActions<State, ActionRegistry>({
    actions,
    name,
  });
  const AppStateContext = createContext<
    AppStateContextTuple<State, ActionRegistry> | undefined
  >(defaultState !== undefined ? [defaultState, defaultActions] : undefined);
  const reducer = _createAppStateReducer<State, ActionRegistry>(actions);
  const actionTypes = objectKeys(actions);
  const useNamedAppStateContext = (hookName: string) => {
    return useAppStateContext({ AppStateContext, name, hookName });
  };

  return {
    useContext: () => {
      return useNamedAppStateContext("useContext");
    },
    useState: () => {
      return useNamedAppStateContext("useState")[0];
    },
    useDispatch: () => {
      return useNamedAppStateContext("useDispatch")[1];
    },
    Provider: _createAppStateProvider<InitArg, State, ActionRegistry>({
      AppStateContext,
      reducer,
      actionTypes,
      initialState,
      initArg,
      initFn,
    }),
  };
}
