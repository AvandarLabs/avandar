import type { Page } from "@playwright/test";

// Every DocsView / PickerBuilder setter returns `this`, matching the real
// fluent API, so a setter the hook calls but this stub forgot fails loudly
// here rather than silently skipping an option.
const DOCS_VIEW_SETTERS = [
  "setMode",
  "setMimeTypes",
  "setIncludeFolders",
  "setOwnedByMe",
  "setEnableDrives",
  "setLabel",
] as const;

const PICKER_BUILDER_SETTERS = [
  "addView",
  "setOAuthToken",
  "setDeveloperKey",
  "setAppId",
  "setOrigin",
  "setMaxItems",
  "setSelectableMimeTypes",
] as const;

const PICKER_CONSTANTS = {
  DocsViewMode: { LIST: "list", GRID: "grid" },
  ViewId: { SPREADSHEETS: "spreadsheets" },
  Action: { PICKED: "picked", CANCEL: "cancel", ERROR: "error" },
};

type FakePickerResponse = {
  action: string;
  viewToken: [string];
  docs: Array<{ id: string; name: string }>;
};

// oxlint-disable-next-line avandar/function-length -- serialized browser init
function _installFakeGooglePickerInWindow(options: {
  pickedSheet: { id: string; name: string };
  docsViewSetters: readonly string[];
  pickerBuilderSetters: readonly string[];
  pickerConstants: {
    DocsViewMode: { LIST: string; GRID: string };
    ViewId: { SPREADSHEETS: string };
    Action: { PICKED: string; CANCEL: string; ERROR: string };
  };
}): void {
  // Playwright serializes this init script without its module scope.
  const makeFluentStub = (methodNames: readonly string[]) => {
    const stub: Record<string, (...params: unknown[]) => unknown> = {};
    methodNames.forEach((methodName) => {
      stub[methodName] = () => {
        return stub;
      };
    });
    return stub;
  };

  let onPicked: ((response: FakePickerResponse) => void) | undefined;
  const triggerPick = (visible: boolean) => {
    if (visible && onPicked) {
      // The hook checks this against `ViewId.SPREADSHEETS` before accepting.
      onPicked({
        action: "picked",
        viewToken: ["spreadsheets"],
        docs: [options.pickedSheet],
      });
    }
  };
  const makeBuilder = () => {
    const builder = makeFluentStub(options.pickerBuilderSetters);
    builder.setCallback = (callback: unknown) => {
      onPicked = callback as (response: FakePickerResponse) => void;
      return builder;
    };
    builder.build = () => {
      return { setVisible: triggerPick };
    };
    return builder;
  };
  const googleWindow = window as { google?: object };
  googleWindow.google = {
    ...googleWindow.google,
    picker: {
      PickerBuilder: function PickerBuilderStub() {
        return makeBuilder();
      },
      DocsView: function DocsViewStub() {
        return makeFluentStub(options.docsViewSetters);
      },
      ...options.pickerConstants,
    },
  };
}

/**
 * Installs a stand-in `window.google.picker` so a spec can drive a pick.
 *
 * The Picker cannot be automated: it renders inside a `docs.google.com` iframe
 * that requires a live Google **browser session** (its own, separate from
 * the OAuth token), and refuses to load without one. So the picker is the one
 * part of this flow a spec has to stub, and everything downstream of the pick
 * (the token lookup, the Drive export, the parse, the dataset) stays real.
 *
 * Installed via `addInitScript`, which is what makes this work without any
 * production seam: `useGooglePickerAPI` gates on `window.google.picker
 * .PickerBuilder` already being a function, so a namespace present before the
 * app's first render is taken as loaded and Google's `api.js` is never fetched.
 * There is no e2e flag in the app and no test-only branch in the hook.
 *
 * The stub fires its callback synchronously from `setVisible(true)`, so a
 * click on "Pick a sheet" *is* the pick.
 *
 * @param page The page to install into, before it navigates.
 * @param sheet The document the fake Picker hands back.
 */
export async function installFakeGooglePicker(
  page: Page,
  sheet: Readonly<{ id: string; name: string }>,
): Promise<void> {
  await page.addInitScript(_installFakeGooglePickerInWindow, {
    pickedSheet: { id: sheet.id, name: sheet.name },
    docsViewSetters: [...DOCS_VIEW_SETTERS],
    pickerBuilderSetters: [...PICKER_BUILDER_SETTERS],
    pickerConstants: PICKER_CONSTANTS,
  });
}
