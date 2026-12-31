import { useMutation } from "@avandar/query-hooks";
import {
  isAuthApiError,
  isAuthRetryableFetchError,
  isAuthSessionMissingError,
} from "@supabase/supabase-js";
import { useRouter } from "@tanstack/react-router";
import { useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { Logger } from "@/utils/Logger";
import { DesktopRequestTimeLimit } from "@/views/DesktopAuthorizeView/DesktopRequestTimeLimit";
import { isDesktopReturnLink } from "@/views/DesktopAuthorizeView/isDesktopReturnLink";
import { useIsDesktopRequestOver } from "@/views/DesktopAuthorizeView/useIsDesktopRequestOver";
import type {
  DesktopRequest,
  DesktopRequestFailure,
} from "@/views/DesktopAuthorizeView/DesktopAuthorizeView.types";

/**
 * The server's codes for a request that nobody can continue. The first one
 * stands for an expired or unknown request, or one that another account opened.
 * The second one stands for a request that was already answered.
 */
const ENDED_REQUEST_CODES: readonly unknown[] = [
  "oauth_authorization_not_found",
  "validation_failed",
];

/** The state and the actions of `ActiveDesktopRequest`. */
export type DesktopRequestController = {
  /** Whether the person has to start again from the app. */
  isEnded: boolean;

  /** The link that opens the app, once the person has continued. */
  returnLink: string | undefined;

  failure: DesktopRequestFailure | undefined;
  isApprovalPending: boolean;
  isSignOutPending: boolean;
  onContinue: () => void;
  onUseAnotherAccount: () => void;
};

function _getFailureFromError(error: Error): DesktopRequestFailure {
  if (isAuthRetryableFetchError(error)) {
    return "not-reachable";
  }
  return isAuthSessionMissingError(error) ? "signed-out" : "unknown";
}

/**
 * Continues one desktop sign-in with the account of this browser, or signs this
 * browser out for another account. `ActiveDesktopRequest` renders the result.
 */
export function useDesktopRequest(
  request: Readonly<Pick<DesktopRequest, "authorizationId" | "openedAt">>,
): DesktopRequestController {
  const { authorizationId, openedAt } = request;
  const router = useRouter();
  const isTimeOver = useIsDesktopRequestOver(openedAt);
  const [isRefused, setIsRefused] = useState(false);
  // The link holds a one-time code, so it stays in memory only.
  const [returnLink, setReturnLink] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<DesktopRequestFailure | undefined>(
    undefined,
  );

  const [approve, isApprovalPending] = useMutation({
    mutationFn: () => {
      return AuthClient.approveDesktopAuthorization(authorizationId);
    },
    onSuccess: (address) => {
      if (!isDesktopReturnLink(address)) {
        Logger.error("The sign-in server answered with an unexpected address");
        setIsRefused(true);
        return;
      }
      if (!DesktopRequestTimeLimit.isOver(openedAt)) {
        setReturnLink(address);
        window.location.assign(address);
      }
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Continuing to the desktop app failed" });
      if (isAuthApiError(error) && ENDED_REQUEST_CODES.includes(error.code)) {
        setIsRefused(true);
      } else {
        setFailure(_getFailureFromError(error));
      }
    },
  });

  const [signOut, isSignOutPending] = useMutation({
    mutationFn: AuthClient.signOut,
    onSuccess: () => {
      // The route sends a person without a session to the sign-in page.
      return router.invalidate();
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Signing out for another account failed" });
      setFailure("not-signed-out");
    },
  });

  return {
    isEnded: isTimeOver || isRefused,
    returnLink,
    failure,
    isApprovalPending,
    isSignOutPending,
    onContinue: () => {
      setFailure(undefined);
      approve();
    },
    onUseAnotherAccount: () => {
      setFailure(undefined);
      signOut();
    },
  };
}
