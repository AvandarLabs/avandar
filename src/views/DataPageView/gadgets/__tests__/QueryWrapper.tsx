import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";
import type { ReactNode } from "react";

/** Provides an isolated query client for a gadget integration test. */
export function QueryWrapper({ children }: { children: ReactNode }): ReactNode {
  const [client] = useState(() => {
    return new QueryClient({ defaultOptions: { queries: { retry: false } } });
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
