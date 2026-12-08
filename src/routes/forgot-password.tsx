import { useMutation } from "@avandar/query-hooks";
import { Trans, useLingui } from "@lingui/react/macro";
import { Alert, Button, Group, Stack, TextInput } from "@mantine/core";
import { isEmail, useForm } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { getAuthErrorKindFromError } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import { AuthFormErrorAlert } from "@/components/forms/AuthFormErrorAlert/AuthFormErrorAlert";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { BackToLoginLink } from "@/components/layouts/AuthLayout/BackToLoginLink";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import type { CaptchaController } from "@/lib/captcha/captcha.types";

export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
  beforeLoad: async () => {
    const session = await AuthClient.getCurrentSession();
    if (session?.user) {
      throw redirect({ to: "/" });
    }
  },
});

/**
 * The reset request's mutation state, plus the captcha widget and any captcha
 * failure.
 */
type ResetPasswordRequestController = {
  sendResetPasswordRequest: (values: { email: string }) => void;
  isResetPasswordPending: boolean;
  captchaWidget: CaptchaController["captchaWidget"];
  captchaErrorMessage: string | undefined;
};

/**
 * Sends the password reset email through the captcha check. A captcha failure
 * is returned as a message for the form to show above its fields. Any other
 * failure is shown as a notification. Called only by `useForgotPasswordForm`,
 * which renders the returned `captchaWidget`.
 */
function useResetPasswordRequest(): ResetPasswordRequestController {
  const { t } = useLingui();
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
  const [captchaErrorMessage, setCaptchaErrorMessage] = useState<string>();
  const [sendResetPasswordRequest, isResetPasswordPending] = useMutation({
    mutationFn: async (values: { email: string }) => {
      await runWithCaptchaToken((captchaToken) => {
        return AuthClient.requestPasswordResetEmail({
          email: values.email,
          captchaToken,
        });
      });
    },
    onSuccess: () => {
      notifications.show({
        title: t`Sent password reset email`,
        message: t`Check your email for a password reset link`,
        color: "success",
      });
    },
    onError: (error) => {
      if (getAuthErrorKindFromError(error) === "captcha-failed") {
        setCaptchaErrorMessage(authErrorToMessage(error));
        return;
      }
      notifications.show({
        title: t`Password reset failed`,
        message: authErrorToMessage(error),
        color: "danger",
      });
    },
  });

  return {
    sendResetPasswordRequest: (values) => {
      setCaptchaErrorMessage(undefined);
      sendResetPasswordRequest(values);
    },
    isResetPasswordPending,
    captchaWidget,
    captchaErrorMessage,
  };
}

function useForgotPasswordForm(isOnline: boolean) {
  const { t } = useLingui();
  const {
    sendResetPasswordRequest,
    isResetPasswordPending,
    captchaWidget,
    captchaErrorMessage,
  } = useResetPasswordRequest();

  const form = useForm({
    mode: "uncontrolled",
    initialValues: {
      email: "",
    },
    validate: {
      email: isEmail(t`Invalid email address`),
    },
  });

  const onFormSubmit = form.onSubmit(async (values) => {
    if (!isOnline || isResetPasswordPending) {
      return;
    }
    sendResetPasswordRequest(values);
  });

  return {
    form,
    onFormSubmit,
    isResetPasswordPending,
    captcha: { widget: captchaWidget, errorMessage: captchaErrorMessage },
  };
}

/**
 * This is where the user can request a password reset by supplying their email
 * and a password reset link will be sent to their email.
 */
function ForgotPasswordPage() {
  const isOnline = useIsOnline();
  const { t } = useLingui();
  const { form, onFormSubmit, isResetPasswordPending, captcha } =
    useForgotPasswordForm(isOnline);

  return (
    <AuthLayout
      title={t`Forgot your password?`}
      subtitle={t`Enter your email to get a reset link`}
    >
      <form onSubmit={onFormSubmit}>
        <Stack>
          {!isOnline ? (
            <Alert color="yellow" variant="light">
              <Trans>Password reset requires an internet connection.</Trans>
            </Alert>
          ) : null}
          <AuthFormErrorAlert message={captcha.errorMessage} />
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
              className="flex-1"
              loading={isResetPasswordPending}
              type="submit"
              disabled={isResetPasswordPending || !isOnline}
            >
              <Trans>Reset password</Trans>
            </Button>
          </Group>
          {captcha.widget}
        </Stack>
      </form>
    </AuthLayout>
  );
}
