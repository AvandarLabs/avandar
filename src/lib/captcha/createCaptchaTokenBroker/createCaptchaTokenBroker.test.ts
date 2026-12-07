import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { createCaptchaTokenBroker } from "./createCaptchaTokenBroker";

describe("createCaptchaTokenBroker", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it("answers a request with the token that already arrived", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.provideToken("token-1");

    await expect(broker.requestToken()).resolves.toBe("token-1");
  });

  it("answers a waiting request once a token arrives", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-1");

    await expect(tokenRequest).resolves.toBe("token-1");
  });

  it("rejects a waiting request when no token arrives in time", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const rejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );

    await vi.advanceTimersByTimeAsync(10_000);

    await rejection;
  });

  it("rejects a waiting request when the widget reports a failure", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    const rejection = expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );

    broker.reportFailure();

    await rejection;
  });

  it("rejects at once when the widget has already failed", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.reportFailure();

    await expect(broker.requestToken()).rejects.toBeInstanceOf(
      CaptchaUnavailableError,
    );
  });

  it("waits for a fresh token after the current one is cleared", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.provideToken("token-1");
    broker.clearToken();
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(tokenRequest).resolves.toBe("token-2");
  });

  it("recovers from a failure once it is cleared and a token arrives", async () => {
    const broker = createCaptchaTokenBroker(10_000);
    broker.reportFailure();
    broker.clearToken();
    const tokenRequest = broker.requestToken();

    broker.provideToken("token-2");

    await expect(tokenRequest).resolves.toBe("token-2");
  });
});
