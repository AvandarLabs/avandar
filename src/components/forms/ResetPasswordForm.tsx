import { Trans, useLingui } from "@lingui/react/macro";
import { Alert, Button, Group, Stack, TextInput } from "@mantine/core";
import { AuthFormErrorAlert } from "@/components/forms/AuthFormErrorAlert/AuthFormErrorAlert";
import { BackToLoginLink } from "@/components/layouts/AuthLayout/BackToLoginLink";
import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { UseFormReturnType } from "@mantine/form";
import type { FormEventHandler, ReactNode } from "react";

/** The values the password reset form collects. */
export type ResetPasswordFormValues = {
  email: string;
};

type Props = {
  form: UseFormReturnType<ResetPasswordFormValues>;
  isOnline: boolean;
  isResetPasswordPending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** The invisible captcha element, or undefined when captcha is inactive. */
  captchaWidget: CaptchaController["captchaWidget"];
  /** A captcha check that did not pass, shown as an alert above the fields. */
  captchaErrorMessage: string | undefined;
};

/**
 * Email form that asks for a password reset email, with a notice while the
 * device is offline. For example, a password reset page renders it with the
 * form state and submit handler from its own hook.
 */
export function ResetPasswordForm({
  form,
  isOnline,
  isResetPasswordPending,
  onSubmit,
  captchaWidget,
  captchaErrorMessage,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();

  return (
    <form onSubmit={onSubmit}>
      <Stack>
        {!isOnline ? (
          <Alert color="warning" variant="light">
            <Trans>Password reset requires an internet connection.</Trans>
          </Alert>
        ) : null}
        <AuthFormErrorAlert message={captchaErrorMessage} />
        <TextInput
          label={t`Email`}
          name="email"
          type="email"
          placeholder={t`Enter your email address`}
          required
          key={form.key("email")}
          {...form.getInputProps("email")}
        />

        <Group justify="space-between" gap="xl" mt="md">
          <BackToLoginLink />
          <Button
            flex={1}
            loading={isResetPasswordPending}
            type="submit"
            disabled={isResetPasswordPending || !isOnline}
          >
            <Trans>Reset password</Trans>
          </Button>
        </Group>
      </Stack>
      {captchaWidget}
    </form>
  );
}
