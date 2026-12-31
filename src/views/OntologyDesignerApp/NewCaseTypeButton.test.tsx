import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  fireEvent,
  makeHasPermissionFromAppRoles,
  render,
  screen,
} from "@/test-utils";
import { NewCaseTypeButton } from "@/views/OntologyDesignerApp/NewCaseTypeButton";
import type { PermissionKey } from "$/models/Permissions/Permissions";
import type { LocalRecordCacheStatus } from "@/clients/localRecords/createLocalRecordCache";

const {
  beginCaseDesignMock,
  chatSessions,
  hasPermissionMock,
  openPanelMock,
  startCaseDesignSessionMock,
} = vi.hoisted(() => {
  return {
    beginCaseDesignMock: vi.fn(),
    chatSessions: { status: "ready" as LocalRecordCacheStatus },
    hasPermissionMock: vi.fn<(permissionKey: PermissionKey) => boolean>(),
    openPanelMock: vi.fn(),
    startCaseDesignSessionMock: vi.fn(),
  };
});

vi.mock("@/hooks/permissions/useHasPermission/useHasPermission", () => {
  return { useHasPermission: hasPermissionMock };
});

vi.mock(
  "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager",
  () => {
    return {
      ChatPanelStateManager: {
        useDispatch: () => {
          return { beginCaseDesign: beginCaseDesignMock, open: openPanelMock };
        },
      },
    };
  },
);

vi.mock("@/components/ChatPanel/ChatSessionProvider/useChatSessions", () => {
  return {
    useChatSessions: () => {
      return chatSessions.status === "ready"
        ? { startCaseDesignSession: startCaseDesignSessionMock }
        : undefined;
    },
    useChatSessionsLoad: () => {
      return { status: chatSessions.status, retry: vi.fn() };
    },
  };
});

describe("NewCaseTypeButton", () => {
  beforeEach(() => {
    beginCaseDesignMock.mockReset();
    hasPermissionMock.mockReset();
    openPanelMock.mockReset();
    startCaseDesignSessionMock.mockReset();
    chatSessions.status = "ready";
  });

  it("offers New case type to a case_types editor", () => {
    hasPermissionMock.mockImplementation(
      makeHasPermissionFromAppRoles({ case_types: "editor" }),
    );
    render(<NewCaseTypeButton />);

    expect(
      screen.getByRole("button", { name: "New case type" }),
    ).toBeInTheDocument();
  });

  it("opens case design only once the chats are loaded", () => {
    hasPermissionMock.mockReturnValue(true);
    chatSessions.status = "loading";
    const { rerender } = render(<NewCaseTypeButton />);
    const button = screen.getByRole("button", { name: "New case type" });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(beginCaseDesignMock).not.toHaveBeenCalled();

    chatSessions.status = "ready";
    rerender(<NewCaseTypeButton />);
    fireEvent.click(screen.getByRole("button", { name: "New case type" }));
    expect(startCaseDesignSessionMock).toHaveBeenCalledOnce();
    expect(beginCaseDesignMock).toHaveBeenCalledOnce();
  });

  it("only opens the chat panel when the chats could not be loaded", () => {
    hasPermissionMock.mockReturnValue(true);
    chatSessions.status = "failed";
    render(<NewCaseTypeButton />);
    fireEvent.click(screen.getByRole("button", { name: "New case type" }));

    expect(openPanelMock).toHaveBeenCalledOnce();
    expect(startCaseDesignSessionMock).not.toHaveBeenCalled();
    expect(beginCaseDesignMock).not.toHaveBeenCalled();
  });

  it("renders nothing for a case_types viewer", () => {
    hasPermissionMock.mockImplementation(
      makeHasPermissionFromAppRoles({ case_types: "viewer" }),
    );
    render(<NewCaseTypeButton />);

    expect(
      screen.queryByRole("button", { name: "New case type" }),
    ).not.toBeInTheDocument();
  });
});
