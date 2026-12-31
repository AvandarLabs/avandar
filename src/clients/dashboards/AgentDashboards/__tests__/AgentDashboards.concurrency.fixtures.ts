import { vi } from "vitest";
import type { AvaPageData } from "@/views/DashboardApp/AvaPage/AvaPage.types";

const doubles = vi.hoisted(() => {
  return {
    getById: vi.fn(),
    updateIfUnchanged: vi.fn(),
    prepareDocument: vi.fn(),
  };
});

/** Persistence doubles used by the card/editor concurrency suite. */
export const { getById, updateIfUnchanged, prepareDocument } = doubles;

vi.mock("@/clients/dashboards/DashboardClient/DashboardClient", () => {
  return {
    DashboardClient: {
      getById: doubles.getById,
      QueryKeys: {
        getAll: () => {
          return ["dashboards"];
        },
        getById: ({ id }: { id: string }) => {
          return ["dashboards", id];
        },
      },
    },
  };
});
vi.mock("@/clients/UserClient", () => {
  return {
    UserClient: {
      canAccessResource: async () => {
        return true;
      },
    },
  };
});
vi.mock("@/clients/dashboards/updateDashboardRowIfUnchanged", () => {
  return { updateDashboardRowIfUnchanged: doubles.updateIfUnchanged };
});
vi.mock("$/db/supabase/AvaSupabase", () => {
  return {
    AvaSupabase: {
      db: () => {
        return {};
      },
    },
  };
});
vi.mock("@/config/AvaQueryClient", () => {
  return { AvaQueryClient: { invalidateQueries: async () => {} } };
});
vi.mock("@/utils/notifications/notify", () => {
  return { notifySuccess: () => {} };
});
vi.mock(
  "@/views/DashboardApp/AvaPage/utils/DashboardColumnBindingPreparation/DashboardColumnBindingPreparation",
  () => {
    return {
      DashboardColumnBindingPreparation: {
        prepareDocument: doubles.prepareDocument,
      },
    };
  },
);
vi.mock(
  "@/views/DashboardApp/DashboardEditorView/useDashboardPuckConfig/useDashboardPuckConfig",
  () => {
    return {
      getDashboardTitleFromPuckData: (data: AvaPageData) => {
        return data.root.props?.title;
      },
    };
  },
);
