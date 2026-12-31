import { match } from "ts-pattern";
import { useCaptchaAuthRequest } from "@/lib/captcha/useCaptchaAuthRequest/useCaptchaAuthRequest";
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
 * `useRegistrationForm`. The returned `captchaWidget` is rendered by
 * `RegistrationForm`.
 *
 * `desktopAuthorizePath` and `onContinueToDesktop` go to `useRegisterUser`.
 */
export function useRegistrationRequest(
  options: Readonly<{
    registrationForm: FormType<RegistrationFormValues>;
    desktopAuthorizePath: string | undefined;
    onContinueToDesktop: (desktopAuthorizePath: string) => void;
  }>,
): RegistrationRequestController {
  const { registrationForm, desktopAuthorizePath, onContinueToDesktop } =
    options;
  const {
    captchaWidget,
    runWithCaptchaToken,
    captchaErrorMessage,
    clearCaptchaErrorMessage,
    onAuthError,
  } = useCaptchaAuthRequest((failure) => {
    match(failure.kind)
      .with("disposable-email", () => {
        registrationForm.setFieldError("email", failure.message);
        registrationForm.focusInput("email");
      })
      .with(undefined, () => {
        registrationForm.setFieldError("email", failure.message);
      })
      .exhaustive();
  });
  const registrationMutation = useRegisterUser({
    desktopAuthorizePath,
    onContinueToDesktop,
    onError: onAuthError,
    runWithCaptchaToken,
  });

  return {
    ...registrationMutation,
    sendRegistrationRequest: (values) => {
      clearCaptchaErrorMessage();
      registrationMutation.sendRegistrationRequest(values);
    },
    captchaWidget,
    captchaErrorMessage,
  };
}
