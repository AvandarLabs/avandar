import { setupI18n } from "@lingui/core";
import { msg } from "@lingui/core/macro";
import { I18nProvider } from "@lingui/react";
import { describe, expect, it, vi } from "vitest";
import { act, renderHook, TestProviders } from "@/test-utils";
import { useMapPBlockConfig } from "@/views/DashboardApp/AvaPage/pblocks/MapPBlock/useMapPBlockConfig";
import type { AvaMap } from "$/models/AvaMap/AvaMap";
import type { AvaMapConfig } from "$/models/AvaMap/AvaMapConfig/AvaMapConfig";
import type { ComponentConfig } from "@puckeditor/core";
import type { ReactNode } from "react";

vi.mock("@/views/DashboardApp/AvaPage/pblocks/MapPBlock/MapPBlock", () => {
  return {
    MapPBlock: () => {
      return null;
    },
  };
});
vi.mock(
  "@/views/DashboardApp/AvaPage/pfields/MapPickerPField/MapPickerPField",
  () => {
    return {
      MapPickerPField: () => {
        return null;
      },
    };
  },
);
vi.mock(
  "@/views/DashboardApp/AvaPage/pfields/MapViewPField/MapViewPField",
  () => {
    return {
      MapViewPField: () => {
        return null;
      },
    };
  },
);

const MAP_ID = "00000000-0000-4000-8000-0000000000f5" as AvaMap.Id;
const BOOKMARK_ID =
  "00000000-0000-4000-8000-0000000000b9" as AvaMapConfig.BookmarkId;

type ResolveData = NonNullable<ComponentConfig["resolveData"]>;

function _resolveData(trigger: "load" | "replace"): unknown {
  const { result } = renderHook(
    () => {
      return useMapPBlockConfig();
    },
    { wrapper: TestProviders },
  );
  const resolveData = result.current.resolveData as ResolveData;
  const params: Parameters<ResolveData>[1] = {
    changed: { mapId: true },
    lastData: null,
    metadata: {},
    parent: null,
    trigger,
  };
  return resolveData(
    {
      props: {
        id: "Map-1",
        mapId: MAP_ID,
        view: { type: "bookmark", bookmarkId: BOOKMARK_ID },
      },
    },
    params,
  );
}

describe("useMapPBlockConfig", () => {
  it("opens a newly picked map on its saved view", () => {
    expect(_resolveData("replace")).toEqual({
      props: { view: { type: "saved" } },
    });
  });

  it("keeps a saved block's view when the page loads", () => {
    expect(_resolveData("load")).toEqual({ props: {} });
  });

  it("updates editor field labels after the active locale changes", () => {
    const localized = setupI18n({
      locale: "en",
      messages: {
        en: {},
        es: { [msg`Height in pixels`.id]: "Altura en píxeles" },
      },
    });
    const { result } = renderHook(useMapPBlockConfig, {
      wrapper: ({ children }: { children: ReactNode }) => {
        return <I18nProvider i18n={localized}>{children}</I18nProvider>;
      },
    });
    expect(result.current.fields?.heightPx?.label).toBe("Height in pixels");

    act(() => {
      localized.activate("es");
    });

    expect(result.current.fields?.heightPx?.label).toBe("Altura en píxeles");
  });
});
