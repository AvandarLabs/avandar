import { Logger } from "@/utils/Logger";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";
import type { User } from "@supabase/supabase-js";

/**
 * The new password, plus the auth calls and captcha wrapper that
 * `updatePasswordAndSignIn` runs with it.
 */
type UpdatePasswordAndSignInOptions = {
  password: string;
  updatePassword: (password: string) => Promise<{ user: Pick<User, "email"> }>;
  signIn: (signInParams: {
    email: string;
    password: string;
    captchaToken?: string;
  }) => Promise<unknown>;
  runWithCaptchaToken: RunWithCaptchaToken;
};

/**
 * Changes the signed-in user's password, then signs the user in with it. For
 * example, a form that changes a signed-in user's password calls it on submit
 * with the password the user typed.
 *
 * The password change is not gated by the captcha, so a failed captcha check
 * never stops it. The follow-up sign-in runs through `runWithCaptchaToken` and
 * carries its token. The function resolves when that sign-in cannot run or
 * fails, after logging the failure, because the session stays valid without it.
 * It rejects only when the password change itself fails.
 */
export async function updatePasswordAndSignIn(
  options: Readonly<UpdatePasswordAndSignInOptions>,
): Promise<void> {
  const { password, updatePassword, signIn, runWithCaptchaToken } = options;
  const { user } = await updatePassword(password);
  const updatedEmail = user.email;
  if (updatedEmail) {
    // The password is already saved here, so a sign-in that cannot complete
    // must not fail the update. The failure is logged instead.
    try {
      await runWithCaptchaToken(async (captchaToken) => {
        await signIn({ email: updatedEmail, password, captchaToken });
      });
    } catch (error) {
      Logger.warn(
        "The new password was saved, but signing in with it did not complete.",
        { error },
      );
    }
  }
}
