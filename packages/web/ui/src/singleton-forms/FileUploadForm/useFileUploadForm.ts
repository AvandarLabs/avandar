import { useForm } from "@ui/hooks/useForm/useForm";
import { useRef, useState } from "react";
import type { FormType } from "@ui/hooks/useForm/useForm.types";
import type { FormEvent, MutableRefObject } from "react";

type FileUploadFormValues = {
  file: File | null;
};

type UseFileUploadFormReturn = {
  form: FormType<FileUploadFormValues>;
  submitBtnRef: MutableRefObject<HTMLButtonElement | null>;
  onFormSubmit: (event?: FormEvent<HTMLFormElement>) => void;
  isSubmitDisabled: boolean;
};

/** Manages file input form state, submission status, and submit focus. */
export function useFileUploadForm(
  onSubmit: (file: File | undefined) => void,
): UseFileUploadFormReturn {
  const form = useForm<FileUploadFormValues>({
    initialValues: { file: null },
  });
  const [isSubmitted, setIsSubmitted] = useState(false);
  const submitBtnRef = useRef<HTMLButtonElement | null>(null);

  form.useFieldWatch("file", () => {
    setIsSubmitted(false);
    // Wait for the browser to clear disabled state before focusing the button.
    requestAnimationFrame(() => {
      submitBtnRef.current?.focus();
    });
  });

  const onFormSubmit = form.onSubmit((values) => {
    onSubmit(values.file ?? undefined);
    setIsSubmitted(true);
  });

  const isSubmitDisabled = form.useWatchValue("file") === null || isSubmitted;
  return { form, submitBtnRef, onFormSubmit, isSubmitDisabled };
}
