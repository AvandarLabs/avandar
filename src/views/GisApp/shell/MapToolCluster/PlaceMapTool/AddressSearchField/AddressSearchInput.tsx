import { useLingui } from "@lingui/react/macro";
import { Button, Group, Input, Loader } from "@mantine/core";
import { useId } from "react";
import type { KeyboardEvent, ReactNode, Ref } from "react";

type Props = {
  text: string;
  setText: (text: string) => void;
  submit: () => void;
  isPending: boolean;
  isInvalid: boolean;
  isCoolingDown: boolean;
  searchButtonRef: Ref<HTMLButtonElement>;
};

function _submitOnEnter({
  event,
  submit,
}: {
  event: KeyboardEvent<HTMLInputElement>;
  submit: () => void;
}): void {
  if (event.key !== "Enter") {
    return;
  }
  event.stopPropagation();
  if (!event.nativeEvent.isComposing && event.keyCode !== 229) {
    event.preventDefault();
    if (!event.repeat) {
      submit();
    }
  }
}

/** The address input, its public-place warning and deliberate Search action. */
export function AddressSearchInput({
  text,
  setText,
  submit,
  isPending,
  isInvalid,
  isCoolingDown,
  searchButtonRef,
}: Readonly<Props>): ReactNode {
  const { t } = useLingui();
  const inputId = useId();
  return (
    <Input.Wrapper
      id={inputId}
      size="xs"
      label={t`Search an address`}
      description={t`For public places only. The search goes to an outside service, so never type a person's home address.`}
    >
      <Group gap="xs" wrap="nowrap">
        <Input
          id={inputId}
          size="xs"
          flex={1}
          miw={0}
          value={text}
          error={isInvalid}
          onChange={(event) => {
            setText(event.currentTarget.value);
          }}
          onKeyDown={(event) => {
            _submitOnEnter({ event, submit });
          }}
          rightSection={isPending ? <Loader size="xs" /> : null}
        />
        <Button
          ref={searchButtonRef}
          type="button"
          size="xs"
          // A native disabled button drops focus out of the popover, which
          // then ignores Escape. `submit` ignores presses while blocked.
          data-disabled={isPending || isCoolingDown}
          onKeyDown={(event) => {
            // Holding Enter must not search again once this search finishes.
            if (event.key === "Enter" && event.repeat) {
              event.preventDefault();
            }
          }}
          onClick={submit}
        >
          {t`Search`}
        </Button>
      </Group>
    </Input.Wrapper>
  );
}
