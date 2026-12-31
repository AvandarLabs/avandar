import { useLingui } from "@lingui/react/macro";
import { PictureMenu } from "./PictureMenu";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<ComponentProps<typeof PictureMenu>, "children"> & {
  className: string | undefined;
  onOpen: () => void;
};

/** Gives header and block pictures the same accessible menu trigger. */
export function PictureChangeMenu({
  className,
  onOpen,
  onChoose,
  onClose,
  ...menu
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <PictureMenu
      {...menu}
      onClose={onClose}
      onChoose={() => {
        onClose();
        onChoose();
      }}
    >
      <button
        className={className}
        type="button"
        aria-label={t`Change this picture`}
        onClick={onOpen}
      />
    </PictureMenu>
  );
}
