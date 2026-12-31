import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import * as React from "react";
import type { ReactNode } from "react";

/** Gives a rendered bar its own query cache. */
export function FilterBarTestWrapper({
  children,
}: {
  children: ReactNode;
}): ReactNode {
  const [client] = React.useState(() => {
    return new QueryClient({
      defaultOptions: { queries: { retry: false } },
    });
  });
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
