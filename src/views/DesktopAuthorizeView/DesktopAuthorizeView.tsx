import { getRouteApi } from "@tanstack/react-router";
import { ActiveDesktopRequest } from "@/views/DesktopAuthorizeView/ActiveDesktopRequest";
import { EndedDesktopRequest } from "@/views/DesktopAuthorizeView/EndedDesktopRequest";
import type { ReactNode } from "react";

const DESKTOP_AUTHORIZE_ROUTE = getRouteApi("/desktop-authorize");

/**
 * The page on which a person agrees to sign in to the desktop app with the
 * account of this browser. An address without a usable request asks them to
 * start again from the app.
 */
export function DesktopAuthorizeView(): ReactNode {
  const { desktopRequest } = DESKTOP_AUTHORIZE_ROUTE.useRouteContext();

  return desktopRequest === undefined ? (
    <EndedDesktopRequest />
  ) : (
    <ActiveDesktopRequest
      key={desktopRequest.authorizationId}
      desktopRequest={desktopRequest}
    />
  );
}
