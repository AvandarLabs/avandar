import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import { IconExternalLink } from "@tabler/icons-react";
import { useEffect, useRef } from "react";
import { BrowserLogin } from "../BrowserLogin";
import { DesktopLoginRequestAlert } from "../DesktopLoginRequestAlert";
import css from "./DesktopSignedOutAction.module.css";
import type { DesktopAccountState } from "../desktopSession.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  account: DesktopAccountState;
  onStartLogin?: () => Promise<void>;
  onCancelLogin?: (loginId: string) => Promise<void>;
}>;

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
  const loginId = login?.id;
  const status = login?.status;
  const isRequesting = loginRequest !== undefined;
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

  const onStart = () => {
    void onStartLogin?.();
  };

  const onCancel = () => {
    if (login) {
      void onCancelLogin?.(login.id);
    }
  };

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
      {login ? (
        <BrowserLogin
          login={login}
          pendingRequest={loginRequest?.kind}
          onCancel={onCancel}
          onTryAgain={onStart}
        />
      ) : (
        <Button
          type="button"
          variant="filled"
          color="primary"
          radius="sm"
          loading={loginRequest?.kind === "start"}
          leftSection={<IconExternalLink size={16} aria-hidden="true" />}
          className={css.continueButton}
          data-testid="browser-login-continue"
          onClick={onStart}
        >
          <Trans>Continue in your browser</Trans>
        </Button>
      )}
    </Stack>
  );
}
