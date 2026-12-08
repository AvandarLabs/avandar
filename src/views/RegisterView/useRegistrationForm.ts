import { useForm } from "@avandar/ui/hooks";
import { useLingui } from "@lingui/react/macro";
import { isEmail } from "@mantine/form";
import { getRouteApi } from "@tanstack/react-router";
import { useState } from "react";
import { getAuthErrorKindFromError } from "@/clients/AuthClient/getAuthErrorKindFromError/getAuthErrorKindFromError";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import { useAuthErrorMessage } from "@/lib/hooks/auth/useAuthErrorMessage/useAuthErrorMessage";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { useRegisterUser } from "@/views/RegisterView/useRegisterUser";
import type {
  RegistrationFormController,
  RegistrationFormValues,
  RegistrationMutationController,
} from "@/views/RegisterView/RegisterView.types";
import type { FormType } from "@avandar/ui/hooks";

const REGISTER_ROUTE = getRouteApi("/register");

/**
 * The sign-up request's mutation state, plus the captcha widget its form
 * renders and any captcha failure it shows.
 */
type RegistrationRequestController = RegistrationMutationController &
  Pick<RegistrationFormController, "captchaWidget" | "captchaErrorMessage">;

/**
 * Sends the sign-up request through the captcha check. A captcha failure is
 * returned as a message for the form to show above its fields. A rejected
 * address is set as the error on the email field of `registrationForm`, and
 * that field takes keyboard focus so a screen reader announces the error.
 * Called only by `useRegistrationForm`, which renders the returned
 * `captchaWidget`.
 */
function useRegistrationRequest(
  registrationForm: FormType<RegistrationFormValues>,
): RegistrationRequestController {
  const { captchaWidget, runWithCaptchaToken } = useCaptcha();
  const authErrorToMessage = useAuthErrorMessage();
  const [captchaErrorMessage, setCaptchaErrorMessage] = useState<string>();
  const registrationMutation = useRegisterUser({
    onError: (error) => {
      if (getAuthErrorKindFromError(error) === "captcha-failed") {
        setCaptchaErrorMessage(authErrorToMessage(error));
        return;
      }
      registrationForm.setFieldError("email", authErrorToMessage(error));
      registrationForm.getInputNode("email")?.focus();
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

/** Builds the registration form state, validation, and submit action. */
export function useRegistrationForm(): RegistrationFormController {
  const isOnline = useIsOnline();
  const searchParams = REGISTER_ROUTE.useSearch();
  const { t } = useLingui();
  const registrationForm = useForm<RegistrationFormValues>({
    mode: "uncontrolled",
    initialValues: {
      email: searchParams.email ?? "",
      password: "",
      confirmPassword: "",
    },
    validate: {
      email: isEmail(t`Invalid email address`),
      confirmPassword: (value, formValues) => {
        return value !== formValues.password
          ? t`Passwords do not match`
          : undefined;
      },
    },
  });
  const {
    sendRegistrationRequest,
    isRegistrationPending,
    isRegistrationSuccess,
    captchaWidget,
    captchaErrorMessage,
  } = useRegistrationRequest(registrationForm);
  const onFormSubmit = registrationForm.onSubmit((values) => {
    if (isOnline && !isRegistrationPending) {
      sendRegistrationRequest(values);
    }
  });

  return {
    registrationForm,
    onFormSubmit,
    isOnline,
    isRegistrationPending,
    isRegistrationSuccess,
    captchaWidget,
    captchaErrorMessage,
  };
}
