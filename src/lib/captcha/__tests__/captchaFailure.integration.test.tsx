import { act, render, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptchaScriptState } from "@/lib/captcha/CaptchaScriptState";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { useCaptcha } from "@/lib/captcha/useCaptcha";
import type { CaptchaController } from "@/lib/captcha/captcha.types";
import type { TurnstileProps } from "@marsidev/react-turnstile";

/**
 * Records the props of the widget rendered last. The Turnstile component is
 * mocked because the real one loads Cloudflare's script and draws a
 * cross-origin frame, which a test cannot drive.
 */
const turnstileState = vi.hoisted(() => {
  return { latestProps: undefined as TurnstileProps | undefined };
});

vi.mock("@marsidev/react-turnstile", () => {
  return {
    Turnstile: (props: TurnstileProps) => {
      turnstileState.latestProps = props;
      return null;
    },
  };
});

vi.mock("$/platform/isDesktop", () => {
  return {
    isDesktop: () => {
      return false;
    },
  };
});

/** One form's captcha: the hook's result and the props of its widget. */
type CaptchaMount = {
  readonly captcha: CaptchaController;
  readonly widget: TurnstileProps;
};

type SubmitOutcome = { isPending: boolean; error: unknown };

/** Mounts one captcha, as one auth form does, and captures its widget. */
function _mountCaptcha(): CaptchaMount {
  const { result } = renderHook(() => {
    return useCaptcha();
  });
  render(<>{result.current.captchaWidget}</>);
  if (turnstileState.latestProps === undefined) {
    throw new Error("The captcha widget was not rendered.");
  }
  return { captcha: result.current, widget: turnstileState.latestProps };
}

/** Starts a submit without waiting for it, and records how it settles. */
function _startSubmit(
  options: Readonly<{
    captcha: CaptchaController;
    run: (captchaToken: string | undefined) => Promise<string>;
  }>,
): SubmitOutcome {
  const outcome: SubmitOutcome = { isPending: true, error: undefined };
  void options.captcha
    .runWithCaptchaToken(options.run)
    .catch((error: unknown) => {
      outcome.error = error;
    })
    .finally(() => {
      outcome.isPending = false;
    });
  return outcome;
}

describe("captcha widget failure handling", () => {
  const run = vi.fn(async (_captchaToken: string | undefined) => {
    return "submitted";
  });

  beforeEach(() => {
    vi.stubEnv("VITE_TURNSTILE_SITE_KEY", "site-key-1");
    vi.useFakeTimers();
    vi.spyOn(console, "warn").mockImplementation(() => {
      return undefined;
    });
    CaptchaScriptState.resetForTests();
    turnstileState.latestProps = undefined;
    run.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("rejects a submit at once when the captcha script fails to load", async () => {
    const { captcha, widget } = _mountCaptcha();
    act(() => {
      widget.scriptOptions?.onError?.();
    });

    const submit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a submit that is already waiting when the captcha script fails to load", async () => {
    const { captcha, widget } = _mountCaptcha();
    const submit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);
    expect(submit.isPending).toBe(true);

    act(() => {
      widget.scriptOptions?.onError?.();
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a submit at once when this browser does not support the captcha", async () => {
    const { captcha, widget } = _mountCaptcha();
    act(() => {
      widget.onUnsupported?.();
    });

    const submit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("keeps rejecting later submits at once after the script has failed", async () => {
    const { captcha, widget } = _mountCaptcha();
    act(() => {
      widget.scriptOptions?.onError?.();
    });

    const firstSubmit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);
    const secondSubmit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);

    expect(firstSubmit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(secondSubmit.isPending).toBe(false);
    expect(secondSubmit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a submit at once on a later form after the script failed on an earlier one", async () => {
    const earlierForm = _mountCaptcha();
    const laterForm = _mountCaptcha();
    act(() => {
      earlierForm.widget.scriptOptions?.onError?.();
    });

    const submit = _startSubmit({ captcha: laterForm.captcha, run });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("rejects a submit that is already waiting when the widget reports an error", async () => {
    const { captcha, widget } = _mountCaptcha();
    const submit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);
    expect(submit.isPending).toBe(true);

    act(() => {
      widget.onError?.("110600");
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeInstanceOf(CaptchaUnavailableError);
  });

  it("logs the widget's error code as a warning when the widget reports an error", () => {
    const { widget } = _mountCaptcha();
    act(() => {
      widget.onError?.("110600");
    });

    expect(console.warn).toHaveBeenCalledWith(
      expect.stringContaining("Turnstile"),
      "110600",
    );
  });

  it("fails submits at once after the widget reports an error, before any token arrives", async () => {
    const { captcha, widget } = _mountCaptcha();
    act(() => {
      widget.onError?.("300010");
    });

    const firstSubmit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);
    const secondSubmit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);

    expect(firstSubmit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(secondSubmit.isPending).toBe(false);
    expect(secondSubmit.error).toBeInstanceOf(CaptchaUnavailableError);
    expect(run).not.toHaveBeenCalled();
  });

  it("uses a token that arrives after the widget reports an error", async () => {
    const { captcha, widget } = _mountCaptcha();
    act(() => {
      widget.onError?.("300010");
    });
    act(() => {
      widget.onSuccess?.("token-1");
    });

    const submit = _startSubmit({ captcha, run });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeUndefined();
    expect(run).toHaveBeenCalledWith("token-1");
  });

  it("lets a later form receive its own token after another form's widget reports an error", async () => {
    const earlierForm = _mountCaptcha();
    const laterForm = _mountCaptcha();
    act(() => {
      earlierForm.widget.onError?.("300010");
    });

    const submit = _startSubmit({ captcha: laterForm.captcha, run });
    await vi.advanceTimersByTimeAsync(0);
    expect(submit.isPending).toBe(true);

    act(() => {
      laterForm.widget.onSuccess?.("token-2");
    });
    await vi.advanceTimersByTimeAsync(0);

    expect(submit.isPending).toBe(false);
    expect(submit.error).toBeUndefined();
    expect(run).toHaveBeenCalledWith("token-2");
  });

  it("passes the invisible size and tabIndex -1 to the widget", () => {
    const { widget } = _mountCaptcha();

    expect(widget.options).toMatchObject({
      size: "invisible",
      tabIndex: -1,
    });
  });

  it("marks the widget container aria-hidden", () => {
    const { widget } = _mountCaptcha();

    expect(widget["aria-hidden"]).toBe(true);
  });
});
