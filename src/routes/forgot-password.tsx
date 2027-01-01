import { useMutation } from "@avandar/query-hooks";
import { useForm } from "@avandar/ui/hooks";
import { useLingui } from "@lingui/react/macro";
import { isEmail } from "@mantine/form";
import { notifications } from "@mantine/notifications";
import { createFileRoute, redirect } from "@tanstack/react-router";
import { z } from "zod";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { ResetPasswordForm } from "@/components/forms/ResetPasswordForm";
import { AuthLayout } from "@/components/layouts/AuthLayout";
import { getDesktopAuthorizePath } from "@/lib/auth/getDesktopAuthorizePath/getDesktopAuthorizePath";
import { useDesktopAuthorizePath } from "@/lib/auth/useDesktopAuthorizePath";
import { useCaptchaAuthRequest } from "@/lib/captcha/useCaptchaAuthRequest/useCaptchaAuthRequest";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import type { ResetPasswordFormValues } from "@/components/forms/ResetPasswordForm";
import type { CaptchaController } from "@/lib/captcha/captcha.types";

/**
 * The reset request's mutation state, plus the captcha widget and any captcha
 * failure.
 */
type ResetPasswordRequestController = {
  sendResetPasswordRequest: (values: ResetPasswordFormValues) => void;
  isResetPasswordPending: boolean;
  captchaWidget: CaptchaController["captchaWidget"];
  captchaErrorMessage: string | undefined;
};

/**
 * Sends the password reset email through the captcha check. A captcha failure
 * is returned as a message for the form to show above its fields. Any other
 * failure is shown as a notification. Called only by `useForgotPasswordForm`.
 * The returned `captchaWidget` is rendered by `ResetPasswordForm`.
 */
function useResetPasswordRequest(): ResetPasswordRequestController {
  const { t } = useLingui();
  const desktopAuthorizePath = useDesktopAuthorizePath();
  const {
    captchaWidget,
    runWithCaptchaToken,
    captchaErrorMessage,
    clearCaptchaErrorMessage,
    onAuthError,
  } = useCaptchaAuthRequest((failure) => {
    notifications.show({
      title: t`Password reset failed`,
      message: failure.message,
      color: "danger",
    });
  });
  const [sendResetPasswordRequest, isResetPasswordPending] = useMutation({
    mutationFn: async (values: ResetPasswordFormValues) => {
      await runWithCaptchaToken((captchaToken) => {
        return AuthClient.requestPasswordResetEmail({
          email: values.email,
          captchaToken,
          desktopAuthorizePath,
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
    onError: onAuthError,
  });

  return {
    sendResetPasswordRequest: (values) => {
      clearCaptchaErrorMessage();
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
    captchaWidget,
    captchaErrorMessage,
  };
}

/**
 * This is where the user can request a password reset by supplying their email
 * and a password reset link will be sent to their email.
 */
function ForgotPasswordPage() {
  const isOnline = useIsOnline();
  const { t } = useLingui();
  const {
    form,
    onFormSubmit,
    isResetPasswordPending,
    captchaWidget,
    captchaErrorMessage,
  } = useForgotPasswordForm(isOnline);

  return (
    <AuthLayout
      title={t`Forgot your password?`}
      subtitle={t`Enter your email to get a reset link`}
    >
      <ResetPasswordForm
        emailField={form.getField("email")}
        isOnline={isOnline}
        isResetPasswordPending={isResetPasswordPending}
        onSubmit={onFormSubmit}
        captchaWidget={captchaWidget}
        captchaErrorMessage={captchaErrorMessage}
      />
    </AuthLayout>
  );
}

/** Handles requests for a password reset link. */
export const Route = createFileRoute("/forgot-password")({
  component: ForgotPasswordPage,
  validateSearch: z.object({
    redirect: z.string().optional().catch(undefined),
  }),
  beforeLoad: async ({ search }) => {
    const session = await AuthClient.getCurrentSession();
    if (session?.user) {
      throw redirect({ to: getDesktopAuthorizePath(search.redirect) ?? "/" });
    }
  },
});
