import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";
import type { User } from "@supabase/supabase-js";

/**
 * The new password and the auth calls that `updatePasswordAndSignIn` makes.
 * The calls are passed in so the flow can run without the real auth client.
 */
type UpdatePasswordAndSignInOptions = {
  /** The new password the signed-in user chose. */
  password: string;
  /** Sets the new password, and returns the user it was set for. */
  updatePassword: (password: string) => Promise<{ user: Pick<User, "email"> }>;
  /** Signs the user in with the new password and a captcha token. */
  signIn: (signInParams: {
    email: string;
    password: string;
    captchaToken?: string;
  }) => Promise<unknown>;
  /** Runs one auth request with a captcha token, as `useCaptcha` provides. */
  runWithCaptchaToken: RunWithCaptchaToken;
};

/**
 * Sets the signed-in user's new password, then signs the user in with it. For
 * example, a form that changes a signed-in user's password calls it on submit
 * with the password the user typed.
 *
 * The sign-in is a second auth request, so it runs through
 * `runWithCaptchaToken` and carries its own captcha token.
 */
export async function updatePasswordAndSignIn(
  options: Readonly<UpdatePasswordAndSignInOptions>,
): Promise<void> {
  const { user: updatedUser } = await options.updatePassword(options.password);
  const updatedEmail = updatedUser?.email;
  if (updatedEmail) {
    // The password has already changed, so a sign-in that fails leaves the
    // new password in place.
    await options.runWithCaptchaToken((captchaToken) => {
      return options.signIn({
        email: updatedEmail,
        password: options.password,
        captchaToken,
      });
    });
  }
}
