import { useState } from "react";
import { getAuthErrorKindFromError } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import { useRegisterUser } from "@/views/RegisterView/useRegisterUser";
import type {
  RegistrationFormController,
  RegistrationFormValues,
  RegistrationMutationController,
} from "@/views/RegisterView/RegisterView.types";
import type { FormType } from "@avandar/ui/hooks";

/**
 * The sign-up request's mutation state, plus the captcha widget its form
 * renders and any captcha failure it shows.
 */
export type RegistrationRequestController = RegistrationMutationController &
  Pick<RegistrationFormController, "captchaWidget" | "captchaErrorMessage">;

/**
 * Sends the sign-up request through the captcha check. A captcha failure is
 * returned as a message for the form to show above its fields. A rejected
 * address is set as the error on the email field of `registrationForm`, and
 * that field takes keyboard focus so a screen reader announces the error. Any
 * other error is set on the same field without moving focus. Called only by
 * `useRegistrationForm`, which renders the returned `captchaWidget`.
 */
export function useRegistrationRequest(
  registrationForm: FormType<RegistrationFormValues>,
): RegistrationRequestController {
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
  const [captchaErrorMessage, setCaptchaErrorMessage] = useState<string>();
  const registrationMutation = useRegisterUser({
    onError: (error) => {
      const authErrorKind = getAuthErrorKindFromError(error);
      if (authErrorKind === "captcha-failed") {
        setCaptchaErrorMessage(authErrorToMessage(error));
        return;
      }
      registrationForm.setFieldError("email", authErrorToMessage(error));
      if (authErrorKind === "disposable-email") {
        registrationForm.getInputNode("email")?.focus();
      }
    },
    runWithCaptchaToken,
  });

  return {
    ...registrationMutation,
    sendRegistrationRequest: (values) => {
      setCaptchaErrorMessage(undefined);
      registrationMutation.sendRegistrationRequest(values);
    },
    captchaWidget,
    captchaErrorMessage,
  };
}
