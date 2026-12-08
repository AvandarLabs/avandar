import { Link } from "@avandar/ui";
import { Trans, useLingui } from "@lingui/react/macro";
import { Button, Loader, PasswordInput, Stack, TextInput } from "@mantine/core";
import { AuthFormErrorAlert } from "@/components/forms/AuthFormErrorAlert/AuthFormErrorAlert";
import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { UseFormReturnType } from "@mantine/form";
import type { FormEventHandler, ReactNode } from "react";

/** The values the sign-in form collects. */
export type SignInFormValues = {
  email: string;
  password: string;
};

type Props = {
  form: UseFormReturnType<SignInFormValues>;
  isSignInPending: boolean;
  onSubmit: FormEventHandler<HTMLFormElement>;
  /** The invisible captcha element, or undefined when captcha is inactive. */
  captchaWidget: CaptchaController["captchaWidget"];
  /** A captcha check that did not pass, shown as an alert above the fields. */
  captchaErrorMessage: string | undefined;
};

/** Email and password sign-in form rendered inside the `/signin` route. */
export function SignInForm({
  form,
  isSignInPending,
  onSubmit,
  captchaWidget,
  captchaErrorMessage,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const passwordInputProps = form.getInputProps("password");

  return (
    <form onSubmit={onSubmit}>
      <Stack>
        <AuthFormErrorAlert message={captchaErrorMessage} />
        <TextInput
          required
          label={t`Email`}
          name="email"
          type="email"
          key={form.key("email")}
          {...form.getInputProps("email")}
        />
        <PasswordInput
          required
          label={t`Password`}
          name="password"
          type="password"
          key={form.key("password")}
          {...passwordInputProps}
          onChange={(event) => {
            passwordInputProps.onChange?.(event);
            form.clearFieldError("password");
          }}
        />
        <Button type="submit" disabled={isSignInPending}>
          <Trans>Sign in</Trans>
          {isSignInPending ? <Loader /> : null}
        </Button>
        <Link to="/forgot-password">
          <Trans>Forgot your password?</Trans>
        </Link>
      </Stack>
      {captchaWidget}
    </form>
  );
}
