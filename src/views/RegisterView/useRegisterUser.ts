import { useMutation } from "@avandar/query-hooks";
import { useLingui } from "@lingui/react/macro";
import { useState } from "react";
import { AuthClient } from "@/clients/AuthClient/AuthClient";
import { notifySuccess } from "@/utils/notifications/notify";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";
import type {
  RegistrationFormValues,
  RegistrationMutationController,
} from "@/views/RegisterView/RegisterView.types";

/**
 * Submits registration credentials and exposes the resulting UI state. Called
 * only by `useRegistrationRequest`.
 *
 * `desktopAuthorizePath` is set when the person came from the desktop app. Then
 * the confirmation email leads there, and `onContinueToDesktop` runs when the
 * new account is signed in without one.
 */
export function useRegisterUser(
  options: Readonly<{
    desktopAuthorizePath: string | undefined;
    onContinueToDesktop: (desktopAuthorizePath: string) => void;
    onError: (error: Error) => void;
    runWithCaptchaToken: RunWithCaptchaToken;
  }>,
): RegistrationMutationController {
  const {
    desktopAuthorizePath,
    onContinueToDesktop,
    onError,
    runWithCaptchaToken,
  } = options;
  const { t } = useLingui();
  const [isRegistrationSuccess, setIsRegistrationSuccess] = useState(false);
  const [sendRegistrationRequest, isRegistrationPending] = useMutation({
    mutationFn: (
      values: Pick<RegistrationFormValues, "email" | "password">,
    ) => {
      return runWithCaptchaToken((captchaToken) => {
        return AuthClient.register({
          email: values.email,
          password: values.password,
          captchaToken,
          desktopAuthorizePath,
        });
      });
    },
    onSuccess: ({ session }) => {
      if (session !== undefined && desktopAuthorizePath !== undefined) {
        onContinueToDesktop(desktopAuthorizePath);
        return;
      }
      setIsRegistrationSuccess(true);
      notifySuccess({
        title: t`Please check your email`,
        message: t`A confirmation email has been sent to your email address.`,
      });
    },
    onError,
  });

  return {
    sendRegistrationRequest,
    isRegistrationPending,
    isRegistrationSuccess,
  };
}
