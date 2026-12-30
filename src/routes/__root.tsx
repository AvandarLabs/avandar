import { ReactQueryDevtools } from "@tanstack/react-query-devtools";
import { createRootRouteWithContext, Outlet } from "@tanstack/react-router";
import { TanStackRouterDevtools } from "@tanstack/react-router-devtools";
import { AppUpdateScreen } from "@/components/AppErrorBoundary/AppUpdateScreen/AppUpdateScreen";
import { AvandarAppProvider } from "@/components/providers/AvandarAppProvider";
import type { AvaRouterRootContext } from "@/config/AvaRouter";

function RouterRootComponent() {
  return (
    <AvandarAppProvider>
      <Outlet />
      <AppUpdateScreen />
      {import.meta.env.VITE_HIDE_DEV_TOOLS === "true" ? null : (
        <>
          <TanStackRouterDevtools />
          <ReactQueryDevtools initialIsOpen={false} />
        </>
      )}
    </AvandarAppProvider>
  );
}

/** This is the root route of the app. It only renders the <App> component. */
export const Route = createRootRouteWithContext<AvaRouterRootContext>()({
  component: RouterRootComponent,
});
