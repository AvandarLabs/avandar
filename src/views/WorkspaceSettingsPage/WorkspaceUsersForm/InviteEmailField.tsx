import { Trans, useLingui } from "@lingui/react/macro";
import { Text } from "@mantine/core";
import { getHotkeyHandler } from "@mantine/hooks";
import { AvaField } from "@/components/forms/AvaForm/AvaField";
import { AvaForm } from "@/components/forms/AvaForm/AvaForm";
import type { AvaFormRef } from "@/components/forms/AvaForm/AvaForm.types";
import type { ReactNode, RefObject } from "react";

type Props = {
  innerFormRef: RefObject<AvaFormRef<{ email: string }> | null>;
  featurePlanType: string | undefined;
  onPressEnter: () => void;
};

/** Renders the invite modal email prompt and email input form. */
export function InviteEmailField({
  innerFormRef,
  featurePlanType,
  onPressEnter,
}: Props): ReactNode {
  const { t } = useLingui();
  return (
    <>
      <Text size="sm" c="dimmed">
        {featurePlanType !== "free" ? (
          <Trans>
            Type or paste an email below. Your workspace will be billed per
            member.
          </Trans>
        ) : (
          <Trans>Type or paste an email below.</Trans>
        )}
      </Text>
      <AvaForm
        ref={innerFormRef}
        hideSubmitButton
        fields={{
          email: AvaField.email({
            key: "email",
            initialValue: "",
            label: t`Email address`,
          }),
        }}
        formElements={["email"]}
        onKeyDown={getHotkeyHandler([
          [
            "Enter",
            (event) => {
              event.preventDefault();
              onPressEnter();
            },
          ],
        ])}
      />
    </>
  );
}
