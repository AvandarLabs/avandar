import { I18nProvider } from "@lingui/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Component, createElement } from "react";
import { vi } from "vitest";
import { i18n } from "@/i18n/i18n";
import type { GoogleToken } from "@/lib/hooks/useGooglePickerAPI";
import type {
  GooglePickerAPI,
  GPickerResponseObject,
} from "@/lib/types/google-picker";
import type { ReactNode } from "react";

function _makeDocsViewStub(
  optionsByView: Map<object, Record<string, unknown>>,
): object {
  const options: Record<string, unknown> = {};
  const view = {
    setMode: (mode: unknown) => {
      options.mode = mode;
      return view;
    },
    setMimeTypes: (mimeTypes: unknown) => {
      options.mimeTypes = mimeTypes;
      return view;
    },
    setIncludeFolders: (included: unknown) => {
      options.includeFolders = included;
      return view;
    },
    setOwnedByMe: (ownedByMe: unknown) => {
      options.ownedByMe = ownedByMe;
      return view;
    },
    setEnableDrives: (enabled: unknown) => {
      options.enableDrives = enabled;
      return view;
    },
    setLabel: (label: unknown) => {
      options.label = label;
      return view;
    },
  };
  optionsByView.set(view, options);
  return view;
}

function _makePickerBuilderStub(options: {
  builderCalls: Map<string, unknown[]>;
  optionsByView: Map<object, Record<string, unknown>>;
  addedViews: unknown[];
  onCallbackRegistered: (
    callback: (response: GPickerResponseObject) => void,
  ) => void;
}) {
  const { builderCalls, optionsByView, addedViews, onCallbackRegistered } =
    options;
  const record = (method: string) => {
    return (...args: unknown[]): unknown => {
      builderCalls.set(method, args);
      return builder;
    };
  };
  const builder = {
    addView: (viewOrId: unknown) => {
      // Recorded in call order, since the tab order is the `addView` order.
      addedViews.push(optionsByView.get(viewOrId as object) ?? viewOrId);
      builderCalls.set("addView", [viewOrId]);
      return builder;
    },
    setOAuthToken: record("setOAuthToken"),
    setDeveloperKey: record("setDeveloperKey"),
    setAppId: record("setAppId"),
    setMaxItems: record("setMaxItems"),
    setSelectableMimeTypes: record("setSelectableMimeTypes"),
    setOrigin: record("setOrigin"),
    setCallback: (method: (response: GPickerResponseObject) => void) => {
      onCallbackRegistered(method);
      builderCalls.set("setCallback", [method]);
      return builder;
    },
    build: () => {
      builderCalls.set("build", []);
      return { setVisible: vi.fn() };
    },
  };
  return builder;
}

/** Builds a test Google OAuth token fixture for `useGooglePicker` tests. */
export function makeTestGoogleToken(): GoogleToken {
  return {
    access_token: "test-access-token",
    // A Google `sub`, which is what the database stores, not a UUID.
    google_account_id: "108374652910384756291",
    google_email: "picker-test@example.com",
  } as GoogleToken;
}

/**
 * A `PickerBuilder` stand-in that records which builder methods were called
 * with which arguments, and captures the callback so a test can drive a Picker
 * response through it.
 */
export function makeRecordingPickerAPI(): {
  pickerAPI: GooglePickerAPI;
  getCallArgs: (method: string) => unknown[] | undefined;
  getAddedViews: () => unknown[];
  fireCallback: (response: GPickerResponseObject) => void;
} {
  let callback: ((response: GPickerResponseObject) => void) | undefined;
  const builderCalls = new Map<string, unknown[]>();
  const optionsByView = new Map<object, Record<string, unknown>>();
  const addedViews: unknown[] = [];

  const builder = _makePickerBuilderStub({
    builderCalls,
    optionsByView,
    addedViews,
    onCallbackRegistered: (registered) => {
      callback = registered;
    },
  });

  /* oxlint-disable-next-line avandar/no-double-assertion --
     The stub implements only the picker members these fixtures call, and
     GooglePickerAPI has many more, so TypeScript cannot relate the stub
     to it */
  const pickerAPI = {
    PickerBuilder: function PickerBuilderStub() {
      return builder;
    },
    DocsView: function DocsViewStub() {
      return _makeDocsViewStub(optionsByView);
    },
    DocsViewMode: { LIST: "list" },
    ViewId: { SPREADSHEETS: "spreadsheets" },
    Action: { PICKED: "picked", CANCEL: "cancel", ERROR: "error" },
  } as unknown as GooglePickerAPI;

  return {
    pickerAPI,
    getCallArgs: (method) => {
      return builderCalls.get(method);
    },
    getAddedViews: () => {
      return addedViews;
    },
    fireCallback: (response) => {
      if (!callback) {
        throw new Error("Expected the builder to have received a callback.");
      }
      callback(response);
    },
  };
}

/**
 * Errors thrown while rendering under {@link pickerBoundaryWrapper}. The hook's
 * missing-app-id guard fires on the render *after* the token query resolves,
 * so it cannot be caught by wrapping `renderHook` in `expect(...).toThrow`.
 */
export const caughtRenderErrors: Error[] = [];

class _RenderErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(error: Error): { hasError: boolean } {
    caughtRenderErrors.push(error);
    return { hasError: true };
  }

  override render(): ReactNode {
    return this.state.hasError ? null : this.props.children;
  }
}

/** Test wrapper providing Lingui I18n and React Query for `useGooglePicker`. */
export function pickerTestWrapper({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return createElement(
    I18nProvider,
    { i18n },
    createElement(QueryClientProvider, { client: queryClient }, children),
  );
}

/**
 * Test wrapper adding a render error boundary around {@link pickerTestWrapper}.
 */
export function pickerBoundaryWrapper({
  children,
}: {
  children: ReactNode;
}): JSX.Element {
  return createElement(
    _RenderErrorBoundary,
    null,
    createElement(pickerTestWrapper, { children }),
  );
}
