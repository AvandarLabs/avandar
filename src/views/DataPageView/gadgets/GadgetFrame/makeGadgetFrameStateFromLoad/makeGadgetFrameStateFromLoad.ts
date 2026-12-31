import type { OpenedGadgetDescriptor } from "$/models/DataPage/gadgets/defineGadgetDescriptor/defineGadgetDescriptor";
import type { GadgetLoad, GadgetResult } from "../../GadgetDataSource.types";

/** Describes the frame to display for a gadget's current state. */
export type GadgetFrameState =
  | { kind: "locked" | "not_set_up" | "loading" | "empty" }
  | { kind: "unavailable"; reason: "deleted" | "restricted" | "failed" }
  | {
      kind: "ready";
      result: GadgetResult;
      isRefreshing: boolean;
      isPlaceholderData?: boolean;
      paused?: "limit" | "unavailable";
    };

/** Resolves the presentation state of a data-backed block. */
export function makeGadgetFrameStateFromLoad({
  opened,
  load,
  isLoading,
  isPlaceholderData,
}: Readonly<{
  opened: OpenedGadgetDescriptor | undefined;
  load: GadgetLoad | undefined;
  isLoading: boolean;
  isPlaceholderData?: boolean;
}>): GadgetFrameState {
  if (!opened) {
    return { kind: "locked" };
  }
  if (!opened.isReady) {
    return { kind: "not_set_up" };
  }
  if (!load) {
    return { kind: "loading" };
  }
  if (load.status === "ready") {
    return {
      kind: "ready",
      result: load.result,
      isRefreshing: isLoading,
      ...(isPlaceholderData ? { isPlaceholderData: true } : {}),
    };
  }
  if (load.status === "paused") {
    return load.result
      ? {
          kind: "ready",
          result: load.result,
          isRefreshing: isLoading,
          paused: load.reason,
          ...(isPlaceholderData ? { isPlaceholderData: true } : {}),
        }
      : { kind: "unavailable", reason: "failed" };
  }
  if (load.status === "empty") {
    return { kind: "empty" };
  }
  return { kind: "unavailable", reason: load.reason };
}
