import { useLingui } from "@lingui/react/macro";
import { PasswordInput, TextInput } from "@mantine/core";
import type { RegistrationFormValues } from "@/views/RegisterView/RegisterView.types";
import type { FormType } from "@avandar/ui/hooks";
import type { ReactElement } from "react";

type Props = {
  registrationForm: FormType<RegistrationFormValues>;
};

/** Renders the email and password inputs for registration. */
export function RegistrationFields({
  registrationForm,
}: Readonly<Props>): ReactElement {
  const { t } = useLingui();
  const emailInputProps = registrationForm.getInputProps("email");

  return (
    <>
      <TextInput
        label={t`Email`}
        name="email"
        type="email"
        required
        autoComplete="email"
        {...emailInputProps}
        onChange={(event) => {
          emailInputProps.onChange?.(event);
          registrationForm.clearFieldError("email");
        }}
      />
      <PasswordInput
        label={t`Password`}
        name="password"
        type="password"
        required
        {...registrationForm.getInputProps("password")}
      />
      <PasswordInput
        label={t`Confirm Password`}
        name="confirmPassword"
        type="password"
        required
        {...registrationForm.getInputProps("confirmPassword")}
      />
    </>
  );
}
