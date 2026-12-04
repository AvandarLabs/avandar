import { Drawer, Modal } from "@mantine/core";
import { ModalsProvider } from "@mantine/modals";
import { createElement, Fragment } from "react";
import { vi } from "vitest";
import { NuxChecklistStateProbe } from "@/components/Nux/NuxChecklistPanel/__tests__/NuxChecklistStateProbe";
import { NuxChecklistPanel } from "@/components/Nux/NuxChecklistPanel/NuxChecklistPanel";
import { NuxCompletionModal } from "@/components/Nux/NuxCompletionModal/NuxCompletionModal";
import { NuxStateManager } from "@/components/Nux/NuxStateManager/NuxStateManager";
import { NuxWelcomeModal } from "@/components/Nux/NuxWelcomeModal/NuxWelcomeModal";
import { DEFAULT_MODAL_PROPS } from "@/config/Theme";
import { render } from "@/test-utils";
import type { NuxProgress } from "$/models/NuxProgress/NuxProgress";
import type { NuxAppState } from "@/components/Nux/NuxStateManager/NuxAppState.types";
import type { ReactNode } from "react";

type PanelExtras = {
  withOpenProductModal?: boolean;
  isDrawerOpen?: boolean;
};

type WrapperProps = {
  children: ReactNode;
};

const _DEFAULT_CHECKLIST_STATE: NuxAppState = {
  isHydrated: true,
  progressId: "p1" as NuxProgress.Id,
  status: "in_progress",
  completedMilestones: [],
  userUnmarkedMilestones: [],
  isCatchUpSuppressed: false,
  activeMilestoneKey: undefined,
  activeStepIndex: 0,
  isPanelExpanded: true,
  blockedReason: undefined,
  recentDatasetId: undefined,
  recentDashboardId: undefined,
};

/** Mounts a fake chat aside and pins window.innerWidth for layout tests. */
export function mountChatAside(): HTMLElement {
  const aside = document.createElement("aside");
  aside.className = "mantine-AppShell-aside";
  vi.spyOn(aside, "getBoundingClientRect").mockReturnValue({
    x: 820,
    y: 0,
    width: 380,
    height: 800,
    top: 0,
    right: 1200,
    bottom: 800,
    left: 820,
    toJSON: () => {
      return {};
    },
  });
  document.body.append(aside);
  Object.defineProperty(window, "innerWidth", {
    configurable: true,
    value: 1200,
  });
  return aside;
}

function _buildExtraOverlays(extras: Readonly<PanelExtras>): ReactNode[] {
  const overlays: ReactNode[] = [
    createElement(NuxWelcomeModal, {
      key: "welcome",
      isOpen: false,
      onStart: vi.fn(),
      onDecline: vi.fn(),
    }),
    createElement(NuxCompletionModal, {
      key: "completion",
      isOpen: false,
      onClose: vi.fn(),
    }),
  ];
  if (extras.withOpenProductModal === true) {
    overlays.push(
      createElement(
        Modal,
        { key: "modal", opened: true, onClose: vi.fn(), title: "Share" },
        "Publish",
      ),
    );
  }
  if (extras.isDrawerOpen !== undefined) {
    overlays.push(
      createElement(
        Drawer,
        {
          key: "drawer",
          opened: extras.isDrawerOpen,
          onClose: vi.fn(),
          position: "right",
          title: "Export",
        },
        "Download PDF",
      ),
    );
  }
  return overlays;
}

/** Renders `NuxChecklistPanel` wrapped in Mantine modals and Nux state. */
export function renderNuxChecklistPanel(
  overrides: Partial<NuxAppState>,
  onOpenMilestone: (key: NuxProgress.MilestoneKey) => void = vi.fn(),
  extras: Readonly<PanelExtras> = {},
): ReturnType<typeof render> {
  const initialStateOverrides: NuxAppState = {
    ..._DEFAULT_CHECKLIST_STATE,
    ...overrides,
  };
  const wrapper = ({ children }: WrapperProps): ReactNode => {
    return createElement(
      ModalsProvider,
      { modalProps: DEFAULT_MODAL_PROPS },
      createElement(NuxStateManager.Provider, {
        initialStateOverrides,
        children: createElement(
          Fragment,
          null,
          ..._buildExtraOverlays(extras),
          children,
          createElement(NuxChecklistStateProbe, { key: "probe" }),
        ),
      }),
    );
  };
  return render(createElement(NuxChecklistPanel, { onOpenMilestone }), {
    wrapper,
  });
}
