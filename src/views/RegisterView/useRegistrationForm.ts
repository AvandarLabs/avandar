import { useForm } from "@avandar/ui/hooks";
import { useLingui } from "@lingui/react/macro";
import { isEmail, matchesField } from "@mantine/form";
import { getRouteApi, useNavigate } from "@tanstack/react-router";
import { useDesktopAuthorizePath } from "@/lib/auth/useDesktopAuthorizePath";
import { useIsOnline } from "@/lib/hooks/browser/useIsOnline/useIsOnline";
import { useRegistrationRequest } from "@/views/RegisterView/useRegistrationRequest/useRegistrationRequest";
import type {
  RegistrationFormController,
  RegistrationFormValues,
} from "@/views/RegisterView/RegisterView.types";

const REGISTER_ROUTE = getRouteApi("/register");

/** Builds the registration form state, validation, and submit action. */
export function useRegistrationForm(): RegistrationFormController {
  const isOnline = useIsOnline();
  const searchParams = REGISTER_ROUTE.useSearch();
  const desktopAuthorizePath = useDesktopAuthorizePath();
  const navigate = useNavigate();
  const { t } = useLingui();
  const registrationForm = useForm<RegistrationFormValues>({
    initialValues: {
      email: searchParams.email ?? "",
      password: "",
      confirmPassword: "",
    },
    validate: {
      email: isEmail(t`Invalid email address`),
      confirmPassword: matchesField("password", t`Passwords do not match`),
    },
  });
  const {
    sendRegistrationRequest,
    isRegistrationPending,
    isRegistrationSuccess,
    captchaWidget,
    captchaErrorMessage,
  } = useRegistrationRequest({
    registrationForm,
    desktopAuthorizePath,
    onContinueToDesktop: (path) => {
      navigate({ to: path });
    },
  });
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
