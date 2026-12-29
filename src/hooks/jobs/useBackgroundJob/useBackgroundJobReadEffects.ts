import { useEffect } from "react";
import { BackgroundJobReadHelpers } from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";
import type {
  BackgroundJobReadContext,
  BackgroundJobReadState,
  BackgroundJobReadTracking,
  BackgroundJobRefetch,
} from "@/hooks/jobs/useBackgroundJob/BackgroundJobReadHelpers";
import type { RefObject } from "react";

/** Inputs synchronizing abort, revocation, and recovery effects for a read. */
export type BackgroundJobReadEffectsOptions = Readonly<{
  context: BackgroundJobReadContext | undefined;
  state: BackgroundJobReadState;
  isInitialIdle: boolean;
  trackingRef: RefObject<BackgroundJobReadTracking>;
  refetch: BackgroundJobRefetch;
}>;

/**
 * Runs the passive abort, revoked-scope cache removal, and initial-fetch
 * handover recovery effects for `useBackgroundJobRead`.
 */
export function useBackgroundJobReadEffects(
  options: BackgroundJobReadEffectsOptions,
): void {
  const { context, state, isInitialIdle, trackingRef, refetch } = options;
  const { scopeAllowed, activeToken } = state;
  useEffect(() => {
    return BackgroundJobReadHelpers.syncActiveRead({
      context,
      activeToken,
      trackingRef,
      refetch,
    });
  }, [context, activeToken, trackingRef, refetch]);
  useEffect(() => {
    return BackgroundJobReadHelpers.syncRevokedScope({ context, scopeAllowed });
  }, [context, scopeAllowed]);
  useEffect(() => {
    BackgroundJobReadHelpers.recoverInitialIdle({
      context,
      activeToken,
      isInitialIdle,
      trackingRef,
      refetch,
    });
  }, [context, activeToken, isInitialIdle, trackingRef, refetch]);
}
