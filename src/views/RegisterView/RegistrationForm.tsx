import { Stack } from "@mantine/core";
import { AuthFormErrorAlert } from "@/components/forms/AuthFormErrorAlert/AuthFormErrorAlert";
import { RegistrationActions } from "@/views/RegisterView/RegistrationActions";
import { RegistrationFields } from "@/views/RegisterView/RegistrationFields";
import { RegistrationStatusMessages } from "@/views/RegisterView/RegistrationStatusMessages";
import { useRegistrationForm } from "@/views/RegisterView/useRegistrationForm";
import type { ReactElement } from "react";

/** Renders the registration fields and submits validated credentials. */
export function RegistrationForm(): ReactElement {
  const {
    registrationForm,
    onFormSubmit,
    isOnline,
    isRegistrationPending,
    isRegistrationSuccess,
    captchaWidget,
    captchaErrorMessage,
  } = useRegistrationForm();

  return (
    <form onSubmit={onFormSubmit}>
      <Stack>
        <RegistrationStatusMessages
          isOnline={isOnline}
          isRegistrationSuccess={isRegistrationSuccess}
        />
        <AuthFormErrorAlert message={captchaErrorMessage} />
        <RegistrationFields registrationForm={registrationForm} />
        <RegistrationActions
          isOnline={isOnline}
          isRegistrationPending={isRegistrationPending}
          isRegistrationSuccess={isRegistrationSuccess}
        />
        {captchaWidget}
      </Stack>
    </form>
  );
}
