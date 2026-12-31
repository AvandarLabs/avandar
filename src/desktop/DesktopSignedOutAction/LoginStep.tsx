import { BrowserLogin } from "../BrowserLogin/BrowserLogin";
import { ContinueButton } from "./ContinueButton/ContinueButton";
import type { SessionLogin } from "$/platform/ipc/contracts/SessionContracts/SessionContracts";
import type { DesktopAccountState } from "../desktopSession.types";
import type { ReactNode } from "react";

type Props = Readonly<
  Pick<DesktopAccountState, "loginRequest"> & {
    login: SessionLogin | undefined;
    onStartLogin?: () => Promise<void>;
    onCancelLogin?: (loginId: string) => Promise<void>;
  }
>;

/** The open or ended sign-in, or the button that starts one. */
export function LoginStep({
  login,
  loginRequest,
  onStartLogin,
  onCancelLogin,
}: Props): ReactNode {
  const onStart = () => {
    void onStartLogin?.();
  };
  if (!login) {
    return (
      <ContinueButton
        isStarting={loginRequest?.kind === "start"}
        onClick={onStart}
      />
    );
  }
  return (
    <BrowserLogin
      login={login}
      pendingRequest={loginRequest?.kind}
      onCancel={() => {
        void onCancelLogin?.(login.id);
      }}
      onTryAgain={onStart}
    />
  );
}
