import { CaptchaUnavailableError } from "@/lib/captcha/CaptchaUnavailableError";
import { valNotEq } from "@avandar/utils";

/**
 * Sits between the captcha widget, which produces tokens whenever it likes,
 * and a form, which needs one token at the moment it submits. Each token is
 * handed out once, because a captcha token can be verified only once.
 */
export type CaptchaTokenBroker = {
  /**
   * The widget produced a token. Hands it to the earliest waiting request, or
   * holds it for the next request when none is waiting. A held token is
   * replaced by a newer one.
   */
  provideToken: (token: string) => void;
  /** The widget reported an error. Rejects every waiting request. */
  reportFailure: () => void;
  /**
   * Forgets the held token and any failure, for example when the widget's
   * token expires. Requests that are already waiting are not affected.
   */
  clearToken: () => void;
  /**
   * Resolves with the held token, or with the next one to arrive. Each token
   * is handed out once, so no other request receives it. Rejects with
   * `CaptchaUnavailableError` when the widget has failed or when no token
   * arrives within the timeout.
   */
  requestToken: () => Promise<string>;
};

/** A token request waiting for the widget. Its timer rejects it on timeout. */
type TokenWaiter = {
  resolve: (token: string) => void;
  reject: (error: CaptchaUnavailableError) => void;
  timeoutId: ReturnType<typeof setTimeout>;
};

/**
 * Holds the token requests that are waiting for the widget, in arrival order.
 * A request that waits longer than `timeoutMs` is rejected, and its timer is
 * cleared as soon as the request settles.
 */
function _createTokenWaiterQueue(timeoutMs: number): {
  /** Waits for the next token, or rejects when none arrives in time. */
  wait: () => Promise<string>;
  /**
   * Hands the token to the earliest waiting request and returns true. Returns
   * false, without settling any request, when none is waiting.
   */
  handToFirstWaiter: (token: string) => boolean;
  /** Rejects every waiting request with the error. */
  rejectAll: (error: CaptchaUnavailableError) => void;
} {
  let tokenWaiters: TokenWaiter[] = [];

  const removeTokenWaiter = (tokenWaiterToRemove: TokenWaiter) => {
    clearTimeout(tokenWaiterToRemove.timeoutId);
    tokenWaiters = tokenWaiters.filter(valNotEq(tokenWaiterToRemove));
  };

  return {
    wait: () => {
      return new Promise<string>((resolve, reject) => {
        const tokenWaiter: TokenWaiter = {
          resolve,
          reject,
          timeoutId: setTimeout(() => {
            removeTokenWaiter(tokenWaiter);
            reject(new CaptchaUnavailableError());
          }, timeoutMs),
        };
        tokenWaiters = [...tokenWaiters, tokenWaiter];
      });
    },
    handToFirstWaiter: (token) => {
      const firstWaiter = tokenWaiters.at(0);
      if (firstWaiter === undefined) {
        return false;
      }
      removeTokenWaiter(firstWaiter);
      firstWaiter.resolve(token);
      return true;
    },
    rejectAll: (error) => {
      const allWaiters = tokenWaiters;
      tokenWaiters = [];
      allWaiters.forEach((tokenWaiter) => {
        clearTimeout(tokenWaiter.timeoutId);
        tokenWaiter.reject(error);
      });
    },
  };
}

/**
 * Creates a broker that gives each token request up to `timeoutMs` to receive
 * a token, and hands each token to one request only. For example, a form hook
 * creates one broker for its widget, then asks it for a token on submit.
 */
export function createCaptchaTokenBroker(
  timeoutMs: number,
): CaptchaTokenBroker {
  let currentToken: string | undefined;
  let hasFailed = false;
  const tokenWaiterQueue = _createTokenWaiterQueue(timeoutMs);

  return {
    provideToken: (token) => {
      hasFailed = false;
      if (!tokenWaiterQueue.handToFirstWaiter(token)) {
        currentToken = token;
      }
    },
    reportFailure: () => {
      currentToken = undefined;
      hasFailed = true;
      tokenWaiterQueue.rejectAll(new CaptchaUnavailableError());
    },
    clearToken: () => {
      currentToken = undefined;
      hasFailed = false;
    },
    requestToken: () => {
      if (currentToken !== undefined) {
        const heldToken = currentToken;
        currentToken = undefined;
        return Promise.resolve(heldToken);
      }
      if (hasFailed) {
        return Promise.reject(new CaptchaUnavailableError());
      }
      return tokenWaiterQueue.wait();
    },
  };
}
