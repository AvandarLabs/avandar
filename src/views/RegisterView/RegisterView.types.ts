import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { FormType } from "@avandar/ui/hooks";
import type { FormEvent } from "react";

/** Values collected by the self-registration form. */
export type RegistrationFormValues = {
  email: string;
  password: string;
  confirmPassword: string;
};

/** State and actions consumed by the registration form components. */
export type RegistrationFormController = {
  registrationForm: FormType<RegistrationFormValues>;
  onFormSubmit: (event?: FormEvent<HTMLFormElement>) => void;
  isOnline: boolean;
  isRegistrationPending: boolean;
  isRegistrationSuccess: boolean;
  /** The invisible captcha element to render inside the form, or undefined. */
  captchaWidget: CaptchaController["captchaWidget"];
  /** A captcha check that did not pass, shown as an alert above the fields. */
  captchaErrorMessage: string | undefined;
};

/** Mutation state and action for submitting registration credentials. */
export type RegistrationMutationController = {
  sendRegistrationRequest: (
    values: Pick<RegistrationFormValues, "email" | "password">,
  ) => void;
  isRegistrationPending: boolean;
  isRegistrationSuccess: boolean;
};
