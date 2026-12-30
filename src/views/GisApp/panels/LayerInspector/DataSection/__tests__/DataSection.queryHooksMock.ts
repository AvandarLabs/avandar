import { useEffect, useRef, useState } from "react";

type MockQueryState = {
  data: unknown;
  isSuccess: boolean;
  isError: boolean;
  fetchStatus: "fetching" | "idle";
};

/** Lightweight useQuery stand-in used by DataSection tests. */
export function useMockDataSectionQuery(options: {
  enabled?: boolean;
  queryKey: unknown;
  queryFn: (context: { signal: AbortSignal }) => Promise<unknown>;
}): [unknown, boolean, MockQueryState] {
  const enabled = options.enabled !== false;
  const queryFnRef = useRef(options.queryFn);
  queryFnRef.current = options.queryFn;
  const [state, setState] = useState<MockQueryState>({
    data: undefined,
    isSuccess: false,
    isError: false,
    fetchStatus: enabled ? "fetching" : "idle",
  });
  const queryKey = JSON.stringify(options.queryKey);
  useEffect(() => {
    if (!enabled) {
      return undefined;
    }
    let isCancelled = false;
    void queryFnRef.current({ signal: new AbortController().signal }).then(
      (data) => {
        if (!isCancelled) {
          setState({
            data,
            isSuccess: true,
            isError: false,
            fetchStatus: "idle",
          });
        }
      },
      () => {
        if (!isCancelled) {
          setState({
            data: undefined,
            isSuccess: false,
            isError: true,
            fetchStatus: "idle",
          });
        }
      },
    );
    return () => {
      isCancelled = true;
    };
  }, [enabled, queryKey]);
  return [state.data, enabled && !state.isSuccess && !state.isError, state];
}
