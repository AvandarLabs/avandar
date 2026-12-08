import { expect, test } from "./fixtures/e2e.fixture";

test.describe("captcha token", () => {
  test("the sign-in request carries the token the captcha produced", async ({
    page,
    e2eWorkerDb,
  }) => {
    const signInRequestPromise = page.waitForRequest((request) => {
      return (
        request.method() === "POST" &&
        request.url().includes("/auth/v1/token") &&
        request.url().includes("grant_type=password")
      );
    });

    await page.goto("/signin", { waitUntil: "domcontentloaded" });
    await page.getByLabel("Email").fill(e2eWorkerDb.primaryUser.email);
    await page
      .getByRole("textbox", { name: "Password" })
      .fill(e2eWorkerDb.primaryUser.password);
    await page.getByRole("button", { name: "Sign in" }).click();

    const signInRequest = await signInRequestPromise;
    const requestBody = signInRequest.postDataJSON() as {
      gotrue_meta_security?: { captcha_token?: string };
    };

    // The token the stubbed Turnstile script hands out. Its presence proves
    // the whole chain: the widget rendered, the form waited for it, and the
    // auth client put it where Supabase Auth reads it.
    expect(requestBody.gotrue_meta_security?.captcha_token).toBe(
      "XXXX.DUMMY.TOKEN.XXXX",
    );
  });
});
