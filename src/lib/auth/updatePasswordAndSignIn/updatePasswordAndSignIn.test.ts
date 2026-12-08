// Covers changing a password, then signing in with it. The password change is
// not gated by the captcha, so a failed captcha check must not stop it. The
// follow-up sign-in is best-effort: when it cannot run or fails, the
// failure is logged and the function still resolves.
import { afterEach, describe, expect, it, vi } from "vitest";
import { updatePasswordAndSignIn } from "@/lib/auth/updatePasswordAndSignIn/updatePasswordAndSignIn";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { Logger } from "@/utils/Logger";
import type { RunWithCaptchaToken } from "@/lib/captcha/captcha.types";
import type { Mock, MockInstance } from "vitest";

const EMAIL = "person@example.test";
const NEW_PASSWORD = "new-password-1";
const SIGN_IN_NOT_COMPLETED_MESSAGE =
  "The new password was saved, but signing in with it did not complete.";

type SignInParams = { email: string; password: string; captchaToken?: string };

/** Stands in for `updatePassword` on a user who has an email address. */
function _createUpdatePasswordStub(): Mock<
  (password: string) => Promise<{ user: { email: string } }>
> {
  return vi.fn((_password: string) => {
    return Promise.resolve({ user: { email: EMAIL } });
  });
}

/** Stands in for `signIn` on a sign-in that succeeds. */
function _createSignInStub(): Mock<
  (signInParams: SignInParams) => Promise<undefined>
> {
  return vi.fn((_signInParams: SignInParams) => {
    return Promise.resolve(undefined);
  });
}

/**
 * Spies on `Logger.warn` and silences it, so a test can check the arguments
 * it was called with.
 */
function _spyOnLoggerWarn(): MockInstance<(...args: unknown[]) => void> {
  return vi.spyOn(Logger, "warn").mockImplementation(() => {
    return undefined;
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

  it("signs in with the token from the captcha check when one is available", async () => {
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

  it("changes the password even when the captcha check produces no token", async () => {
    _spyOnLoggerWarn();
    const updatePassword = _createUpdatePasswordStub();
    const signIn = _createSignInStub();

    await expect(
      updatePasswordAndSignIn({
        password: NEW_PASSWORD,
        updatePassword,
        signIn,
        runWithCaptchaToken: _failCaptchaCheck(),
      }),
    ).resolves.toBeUndefined();
    expect(updatePassword).toHaveBeenCalledWith(NEW_PASSWORD);
    expect(signIn).not.toHaveBeenCalled();
  });

  it("logs the skipped sign-in with the captcha error when the check produces no token", async () => {
    const warn = _spyOnLoggerWarn();
    const updatePassword = _createUpdatePasswordStub();
    const signIn = _createSignInStub();

    await updatePasswordAndSignIn({
      password: NEW_PASSWORD,
      updatePassword,
      signIn,
      runWithCaptchaToken: _failCaptchaCheck(),
    });

    expect(warn).toHaveBeenCalledWith(SIGN_IN_NOT_COMPLETED_MESSAGE, {
      error: expect.any(CaptchaUnavailableError),
    });
  });

  it("resolves and logs the error when the follow-up sign-in fails", async () => {
    const warn = _spyOnLoggerWarn();
    const updatePassword = _createUpdatePasswordStub();
    const signInError = new Error("Invalid login credentials");
    const signIn = vi.fn((_signInParams: SignInParams) => {
      return Promise.reject(signInError);
    });

    await expect(
      updatePasswordAndSignIn({
        password: NEW_PASSWORD,
        updatePassword,
        signIn,
        runWithCaptchaToken: _passCaptchaCheck("captcha-token-1"),
      }),
    ).resolves.toBeUndefined();
    expect(warn).toHaveBeenCalledWith(SIGN_IN_NOT_COMPLETED_MESSAGE, {
      error: signInError,
    });
  });

  it("rejects without attempting the sign-in when the password update fails", async () => {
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
