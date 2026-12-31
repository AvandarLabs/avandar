import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Stack, Text } from "@mantine/core";
import { match } from "ts-pattern";
import { AuthFormErrorAlert } from "@/components/forms/AuthFormErrorAlert/AuthFormErrorAlert";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { AuthFooter } from "@/components/layouts/AuthLayout/AuthFooter";
import css from "@/views/DesktopAuthorizeView/DesktopRequestConfirmation/DesktopRequestConfirmation.module.css";
import type { DesktopRequest } from "@/views/DesktopAuthorizeView/DesktopAuthorizeView.types";
import type { DesktopRequestController } from "@/views/DesktopAuthorizeView/useDesktopRequest";
import type { ReactNode } from "react";

type Props = Pick<DesktopRequest, "accountEmail"> &
  Omit<DesktopRequestController, "isEnded" | "returnLink">;

/** Says why the last action did not work, and what to do next. */
function useFailureMessage(
  failure: DesktopRequestController["failure"],
): string | undefined {
  const { t } = useLingui();
  return match(failure)
    .with(undefined, () => {
      return undefined;
    })
    .with("not-reachable", () => {
      return t`Avandar could not be reached. Check your internet connection, then select Continue again.`;
    })
    .with("signed-out", () => {
      return t`You are no longer signed in to this browser. Select Use another account, then sign in again.`;
    })
    .with("not-signed-out", () => {
      return t`You are still signed in to this browser. Check your internet connection, then select Use another account again.`;
    })
    .with("unknown", () => {
      return t`Avandar could not continue to the app. Select Continue again in a moment. If that does not help, start again from the app.`;
    })
    .exhaustive();
}

/** The two answers to the question: continue, or use another account. */
function _ConfirmationActions({
  isApprovalPending,
  isSignOutPending,
  onContinue,
  onUseAnotherAccount,
}: Readonly<Omit<Props, "accountEmail" | "failure">>): ReactNode {
  return (
    <Stack gap="xs">
      <Button
        fullWidth
        loading={isApprovalPending}
        disabled={isSignOutPending}
        onClick={onContinue}
      >
        <Trans>Continue</Trans>
      </Button>
      <Button
        fullWidth
        variant="default"
        loading={isSignOutPending}
        disabled={isApprovalPending}
        onClick={onUseAnotherAccount}
      >
        <Trans>Use another account</Trans>
      </Button>
    </Stack>
  );
}

/**
 * Asks a person whether to sign in to the desktop app with the account of this
 * browser. Rendered by `ActiveDesktopRequest` until they continue.
 */
export function DesktopRequestConfirmation({
  accountEmail,
  failure,
  isApprovalPending,
  isSignOutPending,
  onContinue,
  onUseAnotherAccount,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const failureMessage = useFailureMessage(failure);

  return (
    <AuthLayout
      title={t`Sign in to the Avandar app`}
      subtitle={t`Continue only if you just started signing in from the app.`}
      footer={<AuthFooter />}
    >
      <Stack>
        <AuthFormErrorAlert message={failureMessage} />
        <Text ta="center">
          <Trans>
            You are signed in to this browser as{" "}
            <Text component="bdi" fw={500} className={css.accountEmail}>
              {accountEmail}
            </Text>
          </Trans>
        </Text>
        <_ConfirmationActions
          isApprovalPending={isApprovalPending}
          isSignOutPending={isSignOutPending}
          onContinue={onContinue}
          onUseAnotherAccount={onUseAnotherAccount}
        />
      </Stack>
    </AuthLayout>
  );
}
