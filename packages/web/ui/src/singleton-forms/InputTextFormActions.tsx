import { Button, Loader } from "@mantine/core";

type Props = {
  showSubmitButton: boolean;
  showCancelButton: boolean;
  submitLabel: string;
  cancelLabel: string;
  isSubmitting: boolean;
  isSubmitDisabled: boolean;
  onCancel?: () => void;
};

/** Submit and cancel action buttons for `InputTextForm`. */
export function InputTextFormActions({
  showSubmitButton,
  showCancelButton,
  submitLabel,
  cancelLabel,
  isSubmitting,
  isSubmitDisabled,
  onCancel,
}: Props): JSX.Element {
  return (
    <>
      {showSubmitButton ? (
        <Button type="submit" disabled={isSubmitDisabled}>
          {submitLabel}
          {isSubmitting ? <Loader /> : null}
        </Button>
      ) : null}
      {showCancelButton ? (
        <Button variant="default" onClick={onCancel}>
          {cancelLabel}
        </Button>
      ) : null}
    </>
  );
}
