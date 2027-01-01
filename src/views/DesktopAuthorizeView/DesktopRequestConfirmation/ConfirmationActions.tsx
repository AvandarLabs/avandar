import { Trans } from "@lingui/react/macro";
import { Button, Stack } from "@mantine/core";
import type { DesktopRequestController } from "@/views/DesktopAuthorizeView/useDesktopRequest";
import type { ReactNode } from "react";

type Props = Readonly<
  Pick<
    DesktopRequestController,
    | "isApprovalPending"
    | "isSignOutPending"
    | "onContinue"
    | "onUseAnotherAccount"
  >
>;

/** The two answers to the question: continue, or use another account. */
export function ConfirmationActions({
  isApprovalPending,
  isSignOutPending,
  onContinue,
  onUseAnotherAccount,
}: Props): ReactNode {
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
