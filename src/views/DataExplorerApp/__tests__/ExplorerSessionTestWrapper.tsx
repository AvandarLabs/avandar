import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import { ChatPanelStateManager } from "@/components/ChatPanel/ChatPanelStateManager/ChatPanelStateManager";
import { TestProviders } from "@/test-utils";
import { DataExplorerApp } from "@/views/DataExplorerApp/DataExplorerApp";
import { DataExplorerStateManager } from "@/views/DataExplorerApp/DataExplorerStateManager/DataExplorerStateManager";
import type { DataExplorerUrlSearch } from "@/views/DataExplorerApp/DataExplorerUrlState";
import type { ReactNode } from "react";

type Props = {
  children: ReactNode;
  urlSearch: DataExplorerUrlSearch;
  onNavigate: (search: DataExplorerUrlSearch) => void;
};

/** Provider shell mounting one Data Explorer session for URL-restore tests. */
export function ExplorerSessionTestWrapper({
  children,
  urlSearch,
  onNavigate,
}: Readonly<Props>): ReactNode {
  const [queryClient] = useState(() => {
    return new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });

  return (
    <TestProviders>
      <QueryClientProvider client={queryClient}>
        <ChatPanelStateManager.Provider>
          <DataExplorerStateManager.Provider>
            {children}
            <DataExplorerApp
              urlSearch={urlSearch}
              navigate={({ search }) => {
                onNavigate(search);
              }}
            />
          </DataExplorerStateManager.Provider>
        </ChatPanelStateManager.Provider>
      </QueryClientProvider>
    </TestProviders>
  );
}
