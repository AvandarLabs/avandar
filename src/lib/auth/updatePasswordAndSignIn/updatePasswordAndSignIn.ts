import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";
import type { User } from "@supabase/supabase-js";

/**
 * Changes the signed-in user's password, then signs the user in with it. For
 * example, a form that changes a signed-in user's password calls it on submit
 * with the password the user typed.
 *
 * Both calls run inside one captcha check, which is taken before the password
 * changes. A failed check rejects before anything changes.
 */
export async function updatePasswordAndSignIn(
  options: Readonly<{
    password: string;
    updatePassword: (
      password: string,
    ) => Promise<{ user: Pick<User, "email"> }>;
    signIn: (signInParams: {
      email: string;
      password: string;
      captchaToken?: string;
    }) => Promise<unknown>;
    runWithCaptchaToken: RunWithCaptchaToken;
  }>,
): Promise<void> {
  const { password, updatePassword, signIn, runWithCaptchaToken } = options;
  await runWithCaptchaToken(async (captchaToken) => {
    const { user } = await updatePassword(password);
    if (user.email) {
      // The password is already saved here. A sign-in that fails must not make
      // the update look failed, so the failure is logged and the update
      // succeeds. The session stays valid because the update keeps it.
      try {
        await signIn({ email: user.email, password, captchaToken });
      } catch (error) {
        console.warn(
          "The new password was saved, but signing in with it failed.",
          error,
        );
      }
    }
  });
}
