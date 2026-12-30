import { createContext } from "react";

/** Rate-limit feedback for the current user, workspace and map. */
export type AddressSearchCooldownState = "idle" | "waiting" | "ready";

/** Controls for the provider delay, independent of individual searches. */
export type AddressSearchCooldown = {
  state: AddressSearchCooldownState;
  /** Checks the deadline synchronously, even before the UI updates. */
  isBlocked: () => boolean;
  /** Records the delay from a rate-limited request. */
  start: (seconds: number) => void;
  /** Clears the expired feedback after the next user action. */
  clearReady: () => void;
};

/** Shares only the provider delay with the current place location step. */
export const AddressSearchCooldownContext = createContext<
  AddressSearchCooldown | undefined
>(undefined);
