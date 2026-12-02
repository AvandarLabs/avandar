import { isArray } from "@avandar/utils";
import { Box, Button, FileInput, Group } from "@mantine/core";
import { useI18nMessages } from "@ui/i18n/useI18nMessages";
import { TruncatedFileInputValue } from "./TruncatedFileInputValue";
import { useFileUploadForm } from "./useFileUploadForm";
import type { MIMEType } from "@avandar/utils";
import type { FileInputProps } from "@mantine/core";

type Props = {
  /** Whether the file input should be clearable */
  clearable?: boolean;

  /**
   * MIME types to accept. Passed to the file input as a comma-separated
   * list (HTML `accept` attribute).
   */
  accept: MIMEType | readonly MIMEType[];

  /** Callback fired when a file is submitted */
  onSubmit: (file: File | undefined) => void;

  /** Whether the form is currently submitting */
  isSubmitting?: boolean;

  /** Label for the submit button */
  submitButtonLabel?: string;

  /**
   * Whether the form that wraps this file input should have
   * `width: 100%` applied to it
   */
  fullWidth?: boolean;
} & Omit<FileInputProps, "clearable" | "accept" | "onSubmit">;

const FILE_INPUT_STYLES = {
  input: {
    minWidth: 0,
    maxWidth: "100%",
  },
};

const SUBMIT_BOX_STYLE = { alignSelf: "flex-end", flexShrink: 0 };

/**
 * A file upload field wrapped in a form with validation and a button
 * to submit the file. This is useful for situations where you only
 * need a single file upload field.
 *
 * If you're using multiple file upload fields, use Mantine's `useForm` hook
 * instead of multiple FileUploadField components.
 */
export function FileUploadForm(props: Props): JSX.Element {
  const {
    clearable = true, accept, onSubmit, isSubmitting = false,
    submitButtonLabel, fullWidth, ...fileInputProps
  } = props;
  const i18n = useI18nMessages();
  const { form, submitBtnRef, onFormSubmit, isSubmitDisabled } =
    useFileUploadForm(onSubmit);
  const widthStyle = fullWidth ? "100%" : undefined;

  return (
    <form
      onSubmit={onFormSubmit}
      style={{ width: widthStyle, minWidth: 0, maxWidth: widthStyle }}
    >
      <Group mt="md" wrap="nowrap" w="100%" align="flex-end" miw={0}>
        <Box miw={0} style={{ flex: 1 }}>
          <FileInput
            w="100%"
            key={form.key("file")}
            {...form.getInputProps("file")}
            clearable={clearable}
            accept={isArray(accept) ? accept.join(",") : accept}
            {...fileInputProps}
            styles={FILE_INPUT_STYLES}
            valueComponent={TruncatedFileInputValue}
          />
        </Box>
        <Box style={SUBMIT_BOX_STYLE}>
          <Button
            ref={submitBtnRef}
            type="submit"
            loading={isSubmitting}
            disabled={isSubmitDisabled}
          >
            {submitButtonLabel ?? i18n.upload}
          </Button>
        </Box>
      </Group>
    </form>
  );
}
