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
  // The same error with another status stands for an answer of a server that
  // has a problem of its own.
  if (isAuthRetryableFetchError(error) && error.status === 0) {
    return "not-reachable";
  }
  return isAuthSessionMissingError(error) ? "signed-out" : "unknown";
}

/** Opens the app with the address of the answer, if the page may still. */
function _openReturnAddress({
  address,
  openedAt,
  onRefused,
  onReturnLink,
}: Readonly<{
  address: string;
  openedAt: number;
  onRefused: () => void;
  onReturnLink: (returnLink: string) => void;
}>): void {
  if (!isDesktopReturnLink(address)) {
    Logger.error("The sign-in server answered with an unexpected address");
    onRefused();
    return;
  }
  if (!DesktopRequestTimeLimit.isOver(openedAt)) {
    onReturnLink(address);
    window.location.assign(address);
  }
}

/** Approves the request and opens the app with the link of the answer. */
function useApproveRequest(
  options: Readonly<{
    request: Pick<DesktopRequest, "authorizationId" | "openedAt" | "userId">;
    onRefused: () => void;
    onFailure: (failure: DesktopRequestFailure) => void;
    onReturnLink: (returnLink: string) => void;
  }>,
): readonly [approve: () => void, isApprovalPending: boolean] {
  const { onRefused, onFailure, onReturnLink } = options;
  const { authorizationId, openedAt, userId } = options.request;
  const router = useRouter();
  const [approve, isApprovalPending] = useMutation({
    mutationFn: async () => {
      const address = await AuthClient.approveDesktopAuthorization({
        authorizationId,
        userId,
      });
      if (address === undefined) {
        // The route reads the session again, so the page names the account that
        // is signed in now, or the person signs in first.
        await router.invalidate();
      }
      return address;
    },
    onSuccess: (address) => {
      if (address !== undefined) {
        _openReturnAddress({ address, openedAt, onRefused, onReturnLink });
      }
    },
    onError: (error) => {
      Logger.error(error, { devMsg: "Continuing to the desktop app failed" });
      if (isAuthApiError(error) && ENDED_REQUEST_CODES.includes(error.code)) {
        onRefused();
      } else {
        onFailure(_getFailureFromError(error));
      }
    },
  });

  return [
    () => {
      approve();
    },
    isApprovalPending,
  ];
}

/** Signs this browser out, so that the person can use another account. */
function useSignOutForAnotherAccount(
  onFailure: (failure: DesktopRequestFailure) => void,
): readonly [signOut: () => void, isSignOutPending: boolean] {
  const router = useRouter();
  const [signOut, isSignOutPending] = useMutation({
    mutationFn: async () => {
      try {
        await AuthClient.signOut();
      } catch (error) {
        Logger.error(error, {
          devMsg: "Signing out for another account failed",
        });
        // The session in this browser usually ends also when the server did not
        // answer. Then the person can go on.
        if ((await AuthClient.getCurrentSession()) !== undefined) {
          onFailure("not-signed-out");
          return;
        }
      }
      // The route sends a person without a session to the sign-in page. The
      // buttons stay busy until then.
      await router.invalidate();
    },
  });

  return [
    () => {
      signOut();
    },
    isSignOutPending,
  ];
}

/**
 * Continues one desktop sign-in with the account of this browser, or signs this
 * browser out for another account. `ActiveDesktopRequest` renders the result.
 */
export function useDesktopRequest(
  request: Readonly<
    Pick<DesktopRequest, "authorizationId" | "openedAt" | "userId">
  >,
): DesktopRequestController {
  const { openedAt } = request;
  const isTimeOver = useIsDesktopRequestOver(openedAt);
  const [isRefused, setIsRefused] = useState(false);
  // The link holds a one-time code, so it stays in memory only.
  const [returnLink, setReturnLink] = useState<string | undefined>(undefined);
  const [failure, setFailure] = useState<DesktopRequestFailure | undefined>(
    undefined,
  );

  const [approve, isApprovalPending] = useApproveRequest({
    request,
    onRefused: () => {
      setIsRefused(true);
    },
    onFailure: setFailure,
    onReturnLink: setReturnLink,
  });
  const [signOut, isSignOutPending] = useSignOutForAnotherAccount(setFailure);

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
