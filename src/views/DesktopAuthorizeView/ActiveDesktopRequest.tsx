import { ApprovedDesktopRequest } from "@/views/DesktopAuthorizeView/ApprovedDesktopRequest";
import { DesktopRequestConfirmation } from "@/views/DesktopAuthorizeView/DesktopRequestConfirmation/DesktopRequestConfirmation";
import { EndedDesktopRequest } from "@/views/DesktopAuthorizeView/EndedDesktopRequest";
import { useDesktopRequest } from "@/views/DesktopAuthorizeView/useDesktopRequest";
import type { DesktopRequest } from "@/views/DesktopAuthorizeView/DesktopAuthorizeView.types";
import type { ReactNode } from "react";

type Props = {
  desktopRequest: DesktopRequest;
};

/**
 * Leads a person through one desktop sign-in: the question whether to continue,
 * the way back to the app, and the end. Rendered by `DesktopAuthorizeView`.
 */
export function ActiveDesktopRequest({
  desktopRequest,
}: Readonly<Props>): ReactNode {
  const { isEnded, returnLink, ...confirmation } =
    useDesktopRequest(desktopRequest);

  if (isEnded) {
    return <EndedDesktopRequest />;
  }
  return returnLink === undefined ? (
    <DesktopRequestConfirmation
      accountEmail={desktopRequest.accountEmail}
      {...confirmation}
    />
  ) : (
    <ApprovedDesktopRequest returnLink={returnLink} />
  );
}
