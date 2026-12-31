import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useEffect, useRef } from "react";
import { BrowserLogin } from "../BrowserLogin";
import { DesktopLoginRequestAlert } from "../DesktopLoginRequestAlert";
import css from "./DesktopSignedOutAction.module.css";
import type { SessionLogin } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { DesktopAccountState } from "../desktopSession.types";
import type { ReactNode, RefObject } from "react";

type Props = Readonly<{
  account: DesktopAccountState;
  onStartLogin?: () => Promise<void>;
  onCancelLogin?: (loginId: string) => Promise<void>;
}>;

/**
 * Moves the focus to the returned region when a change of the sign-in took the
 * focused control away.
 */
function useKeepFocusInRegion({
  loginId,
  status,
  isRequesting,
}: Readonly<{
  loginId: string | undefined;
  status: string | undefined;
  isRequesting: boolean;
}>): RefObject<HTMLDivElement | null> {
  const regionRef = useRef<HTMLDivElement>(null);
  const shownRef = useRef({ loginId, status, isRequesting });

  useEffect(
    function keepFocusWhenControlsChange() {
      const shown = shownRef.current;
      shownRef.current = { loginId, status, isRequesting };
      const haveControlsChanged =
        shown.loginId !== loginId ||
        shown.status !== status ||
        (shown.isRequesting && !isRequesting);
      // The focused button is gone, or was disabled during the request. The
      // region takes the focus and not the next button, so that a key held down
      // cannot press that one too.
      if (haveControlsChanged && document.activeElement === document.body) {
        regionRef.current?.focus();
      }
    },
    [loginId, status, isRequesting],
  );

  return regionRef;
}

/** Opens the sign-in page in the browser. */
function _ContinueButton({
  isStarting,
  onClick,
}: Readonly<{ isStarting: boolean; onClick: () => void }>): ReactNode {
  return (
    <Button
      type="button"
      variant="filled"
      color="primary"
      radius="sm"
      loading={isStarting}
      leftSection={<IconExternalLink size={16} aria-hidden="true" />}
      className={css.continueButton}
      data-testid="browser-login-continue"
      onClick={onClick}
    >
      <Trans>Continue in your browser</Trans>
    </Button>
  );
}

/** The open or ended sign-in, or the button that starts one. */
function _LoginStep({
  login,
  loginRequest,
  onStartLogin,
  onCancelLogin,
}: Readonly<
  Pick<Props, "onStartLogin" | "onCancelLogin"> &
    Pick<DesktopAccountState, "loginRequest"> & {
      login: SessionLogin | undefined;
    }
>): ReactNode {
  const onStart = () => {
    void onStartLogin?.();
  };
  if (!login) {
    return (
      <_ContinueButton
        isStarting={loginRequest?.kind === "start"}
        onClick={onStart}
      />
    );
  }
  return (
    <BrowserLogin
      login={login}
      pendingRequest={loginRequest?.kind}
      onCancel={() => {
        void onCancelLogin?.(login.id);
      }}
      onTryAgain={onStart}
    />
  );
}

/**
 * Offers to sign in through the browser, and then shows how that sign-in
 * stands. The browser opens only when the person selects a button here.
 *
 * Rendered by `DesktopSignedOutContent` when nobody is signed in, and by
 * `DesktopSessionEndedNotice`.
 */
export function DesktopSignedOutAction({
  account,
  onStartLogin,
  onCancelLogin,
}: Props): ReactNode {
  const { t } = useLingui();
  const { session, loginRequest, loginFailure } = account;
  const login = session?.login;
  const regionRef = useKeepFocusInRegion({
    loginId: login?.id,
    status: login?.status,
    isRequesting: loginRequest !== undefined,
  });

  return (
    <Stack
      ref={regionRef}
      role="group"
      aria-label={t`Sign in`}
      tabIndex={-1}
      gap="sm"
      className={css.signedOutAction}
    >
      {loginFailure ? (
        <DesktopLoginRequestAlert
          failure={loginFailure}
          isLoginShown={login !== undefined}
        />
      ) : null}
      <_LoginStep
        login={login}
        loginRequest={loginRequest}
        onStartLogin={onStartLogin}
        onCancelLogin={onCancelLogin}
      />
    </Stack>
  );
}
