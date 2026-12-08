// Covers changing a password and then signing in with it. Both calls run inside
// one captcha check, so a failed check must change nothing, and a sign-in that
// fails after the password is saved must not make the update fail.
import { afterEach, describe, expect, it, vi } from "vitest";
import { updatePasswordAndSignIn } from "@/lib/auth/updatePasswordAndSignIn/updatePasswordAndSignIn";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";

const EMAIL = "person@example.test";
const NEW_PASSWORD = "new-password-1";

type SignInParams = { email: string; password: string; captchaToken?: string };

/** Stands in for `updatePassword` on a user who has an email address. */
function _createUpdatePasswordStub() {
  return vi.fn((_password: string) => {
    return Promise.resolve({ user: { email: EMAIL } });
  });
}

/** Stands in for `signIn` on a sign-in that succeeds. */
function _createSignInStub() {
  return vi.fn((_signInParams: SignInParams) => {
    return Promise.resolve(undefined);
  });
}

/** A captcha check that passes and hands `captchaToken` to the request. */
function _passCaptchaCheck(captchaToken: string): RunWithCaptchaToken {
  return (run) => {
    return run(captchaToken);
  };
}

/** A captcha check that produces no token, as when the widget never loads. */
function _failCaptchaCheck(): RunWithCaptchaToken {
  return () => {
    return Promise.reject(new CaptchaUnavailableError());
  };
}

describe("updatePasswordAndSignIn", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("signs in with the token from the captcha check that covers the password change", async () => {
    const updatePassword = _createUpdatePasswordStub();
    const signIn = _createSignInStub();

    await updatePasswordAndSignIn({
      password: NEW_PASSWORD,
      updatePassword,
      signIn,
      runWithCaptchaToken: _passCaptchaCheck("captcha-token-1"),
    });

    expect(updatePassword).toHaveBeenCalledWith(NEW_PASSWORD);
    expect(signIn).toHaveBeenCalledWith({
      email: EMAIL,
      password: NEW_PASSWORD,
      captchaToken: "captcha-token-1",
    });
  });

  it("rejects without changing the password when the captcha check produces no token", async () => {
    const updatePassword = _createUpdatePasswordStub();
    const signIn = _createSignInStub();

    await expect(
      updatePasswordAndSignIn({
        password: NEW_PASSWORD,
        updatePassword,
        signIn,
        runWithCaptchaToken: _failCaptchaCheck(),
      }),
    ).rejects.toBeInstanceOf(CaptchaUnavailableError);
    expect(updatePassword).not.toHaveBeenCalled();
    expect(signIn).not.toHaveBeenCalled();
  });

  it("resolves when the sign-in after a saved password fails", async () => {
    vi.spyOn(console, "warn").mockImplementation(() => {
      return undefined;
    });
    const updatePassword = _createUpdatePasswordStub();
    const signIn = vi.fn((_signInParams: SignInParams) => {
      return Promise.reject(new Error("Invalid login credentials"));
    });

    await expect(
      updatePasswordAndSignIn({
        password: NEW_PASSWORD,
        updatePassword,
        signIn,
        runWithCaptchaToken: _passCaptchaCheck("captcha-token-1"),
      }),
    ).resolves.toBeUndefined();
    expect(console.warn).toHaveBeenCalled();
  });

  it("rejects without signing in when the password update fails", async () => {
    const updatePassword = vi.fn((_password: string) => {
      return Promise.reject(new Error("Password should be stronger."));
    });
    const signIn = _createSignInStub();

    await expect(
      updatePasswordAndSignIn({
        password: NEW_PASSWORD,
        updatePassword,
        signIn,
        runWithCaptchaToken: _passCaptchaCheck("captcha-token-1"),
      }),
    ).rejects.toThrow("Password should be stronger.");
    expect(signIn).not.toHaveBeenCalled();
  });
});
