import { expect, test } from "./fixtures/e2eWithPictureDraft.fixture";
import { readDraft } from "./helpers/dataPageHelpers";
import { makeSmallPicture } from "./helpers/dataPagePictureEditorHelpers";
import { MEDIUM_WAIT } from "./helpers/timeouts";

test("page setup width works from the keyboard", async ({
  page,
  pictureDraft,
}) => {
  await pictureDraft.open(await pictureDraft.seed());
  const setup = page.getByRole("button", { name: "Page setup" });
  await setup.focus();
  await page.keyboard.press("Enter");
  const selected = page.getByRole("radio", { name: /Standard/ });
  for (
    let press = 0;
    press < 20 &&
    !(await selected.evaluate((element) => {
      return element === document.activeElement;
    }));
    press += 1
  ) {
    await page.keyboard.press("Tab");
  }
  await expect(selected).toBeFocused();
  await page.keyboard.press("ArrowDown");
  await expect(
    page.getByRole("radio", { name: /Full window/ }),
  ).toHaveAttribute("aria-checked", "true");
  await page.keyboard.press("Escape");
  await expect(setup).toBeFocused();
});

test("a picture pasted onto the focused logo survives reload", async ({
  page,
  context,
  pictureDraft,
  browserName,
}) => {
  const dataPageId = await pictureDraft.seed();
  await pictureDraft.open(dataPageId);
  const logo = await makeSmallPicture({ page, width: 29, color: "blue" });
  if (browserName === "chromium") {
    await context.grantPermissions(["clipboard-read", "clipboard-write"], {
      origin: new URL(page.url()).origin,
    });
  }
  await page.evaluate((encoded) => {
    const button = document.createElement("button");
    button.textContent = "Copy test picture";
    Object.assign(button.style, {
      position: "fixed",
      top: "16px",
      right: "16px",
      zIndex: "2147483647",
    });
    document.body.append(button);
    button.addEventListener("click", () => {
      const bytes = Uint8Array.from(atob(encoded), (character) => {
        return character.charCodeAt(0);
      });
      const picture = new Blob([bytes], { type: "image/png" });
      (
        window as typeof window & { copiedPicture: Promise<void> }
      ).copiedPicture = navigator.clipboard.write([
        new ClipboardItem({ "image/png": picture }),
      ]);
    });
  }, logo.buffer.toString("base64"));
  await test.step("Write the picture to the clipboard", async () => {
    await page.getByRole("button", { name: "Copy test picture" }).click();
    await page.evaluate(() => {
      return Promise.race([
        (window as typeof window & { copiedPicture: Promise<void> })
          .copiedPicture,
        new Promise<never>((_, reject) => {
          setTimeout(() => {
            return reject(
              new Error("Writing the test picture to the clipboard timed out"),
            );
          }, 5000);
        }),
      ]);
    });
  });
  await page
    .getByRole("button", { name: "Copy test picture" })
    .evaluate((element) => {
      return element.remove();
    });
  await page.getByRole("button", { name: "Page setup" }).click();
  await page.getByRole("switch", { name: "Logo", exact: true }).check();
  await page.keyboard.press("Escape");
  const spot = page.getByRole("button", { name: /Choose a picture/ });
  const tab = browserName === "webkit" ? "Alt+Tab" : "Tab";
  for (
    let index = 0;
    index < 30 &&
    !(await spot.evaluate((element) => {
      return element === document.activeElement;
    }));
    index += 1
  ) {
    await page.keyboard.press(tab);
  }
  await expect(spot).toBeFocused();
  await page.evaluate(() => {
    document.addEventListener(
      "paste",
      (event) => {
        if (!event.isTrusted) {
          return;
        }
        const evidence = {
          trusted: event.isTrusted,
          target: event.target,
          types: Array.from(event.clipboardData?.items ?? [], (item) => {
            return item.type;
          }),
          sizes: Array.from(event.clipboardData?.files ?? [], (file) => {
            return file.size;
          }),
        };
        (
          window as typeof window & { picturePaste: typeof evidence }
        ).picturePaste = evidence;
      },
      { once: true, capture: true },
    );
  });
  await page.keyboard.press("ControlOrMeta+v");
  const evidence = await page.evaluate(() => {
    const paste = (
      window as typeof window & {
        picturePaste?: {
          trusted: boolean;
          target: EventTarget | null;
          types: string[];
          sizes: number[];
        };
      }
    ).picturePaste;
    return (
      paste && {
        trusted: paste.trusted,
        types: paste.types,
        sizes: paste.sizes,
      }
    );
  });
  expect(evidence?.trusted).toBe(true);
  expect(evidence?.types).toContain("image/png");
  const hasNativeBytes =
    evidence?.sizes.some((size) => {
      return size > 0;
    }) ?? false;
  if (browserName === "firefox" && !hasNativeBytes) {
    // Headless Firefox reports the PNG item but exposes no file bytes.
    const pasteHandled = await page.evaluate((encoded) => {
      const paste = (
        window as typeof window & { picturePaste: { target: EventTarget } }
      ).picturePaste;
      const bytes = Uint8Array.from(atob(encoded), (character) => {
        return character.charCodeAt(0);
      });
      const transfer = new DataTransfer();
      transfer.items.add(new File([bytes], "logo.png", { type: "image/png" }));
      const event = new Event("paste", { bubbles: true, cancelable: true });
      Object.defineProperty(event, "clipboardData", { value: transfer });
      paste.target.dispatchEvent(event);
      return event.defaultPrevented;
    }, logo.buffer.toString("base64"));
    expect(pasteHandled).toBe(true);
  } else {
    expect(hasNativeBytes).toBe(true);
  }
  const storedLogo = page.locator("[data-header-stored-picture] img");
  await expect(storedLogo).toHaveJSProperty("naturalWidth", 29, {
    timeout: MEDIUM_WAIT,
  });
  await expect(
    page
      .getByRole("textbox", { name: "Page content" })
      .locator("img[data-page-picture]"),
  ).toHaveCount(0);
  await expect
    .poll(
      async () => {
        return (await readDraft({ admin: pictureDraft.admin, dataPageId }))
          .header?.logo?.picture;
      },
      { timeout: MEDIUM_WAIT },
    )
    .toMatchObject({ fileId: expect.any(String) });
  await page.reload();
  await expect(storedLogo).toHaveJSProperty("naturalWidth", 29, {
    timeout: MEDIUM_WAIT,
  });
});
