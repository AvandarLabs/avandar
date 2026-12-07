// Covers the sign-in that follows a password change, which is a second auth
// request and must carry its own captcha token, or the sign-in is refused after
// the password has already been updated.
import { describe, expect, it, vi } from "vitest";
import { updatePasswordAndSignIn } from "@/lib/auth/updatePasswordAndSignIn/updatePasswordAndSignIn";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";

const EMAIL = "person@example.test";
const NEW_PASSWORD = "new-password-1";

function _updatePasswordForUserWithEmail(): Promise<{
  user: { email: string };
}> {
  return Promise.resolve({ user: { email: EMAIL } });
}

describe("updatePasswordAndSignIn", () => {
  it("signs in with the captcha token obtained for this submit", async () => {
    const signIn = vi.fn(async () => {
      return undefined;
    });
    const runWithCaptchaToken: RunWithCaptchaToken = (run) => {
      return run("captcha-token-1");
    };

    await updatePasswordAndSignIn({
      password: NEW_PASSWORD,
      updatePassword: _updatePasswordForUserWithEmail,
      signIn,
      runWithCaptchaToken,
    });

    expect(signIn).toHaveBeenCalledWith({
      email: EMAIL,
      password: NEW_PASSWORD,
      captchaToken: "captcha-token-1",
    });
  });

  it("rejects without signing in when the captcha check produces no token", async () => {
    const signIn = vi.fn(async () => {
      return undefined;
    });
    const runWithCaptchaToken: RunWithCaptchaToken = () => {
      return Promise.reject(new CaptchaUnavailableError());
    };

    await expect(
      updatePasswordAndSignIn({
        password: NEW_PASSWORD,
        updatePassword: _updatePasswordForUserWithEmail,
        signIn,
        runWithCaptchaToken,
      }),
    ).rejects.toBeInstanceOf(CaptchaUnavailableError);
    expect(signIn).not.toHaveBeenCalled();
  });
});
