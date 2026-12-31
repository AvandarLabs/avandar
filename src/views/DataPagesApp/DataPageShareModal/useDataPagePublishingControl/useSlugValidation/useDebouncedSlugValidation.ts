import { useEffect } from "react";
import type { DataPage } from "$/models/DataPage/DataPage";
import type { DataPageClient } from "@/clients/dataPages/DataPageClient/DataPageClient";
import type {
  SlugValidationRequest,
  SlugValidationResult,
} from "@/views/DataPagesApp/DataPageShareModal/useDataPagePublishingControl/useSlugValidation/useSlugValidation.types";
import type { Dispatch, RefObject, SetStateAction } from "react";

/** How long the field stays quiet before a slug check goes out. */
const SLUG_VALIDATION_DEBOUNCE_MS = 500;

type DebouncedSlugValidationOptions = {
  dataPageId: DataPage.Id;
  normalisedSlug: string;
  targetVisibility: DataPage.Visibility;
  latestRequestRef: RefObject<SlugValidationRequest | undefined>;
  setLastValidatedSlug: Dispatch<SetStateAction<string | undefined>>;
  setSlugValidationResult: Dispatch<
    SetStateAction<SlugValidationResult | undefined>
  >;
  validateSlug: ReturnType<typeof DataPageClient.useValidateDataPageSlug>[0];
};

type DispatchSlugValidationOptions = {
  dataPageId: DataPage.Id;
  normalisedSlug: string;
  targetVisibility: DataPage.Visibility;
  latestRequestRef: RefObject<SlugValidationRequest | undefined>;
  validateSlug: ReturnType<typeof DataPageClient.useValidateDataPageSlug>[0];
};

function _dispatchSlugValidation(
  options: Readonly<DispatchSlugValidationOptions>,
): void {
  if (options.targetVisibility === "draft") {
    // A draft has no URL, so it has no namespace to collide in.
    return;
  }
  // Recorded BEFORE the request goes out, so `onSuccess` can tell this
  // response from one the user has already typed past. The cleanup below only
  // cancels a request that has not fired yet; one already in flight still
  // resolves, and without this it could land after a newer answer and leave
  // the field spinning on a slug nobody is waiting for.
  options.latestRequestRef.current = {
    slug: options.normalisedSlug,
    visibility: options.targetVisibility,
  };
  options.validateSlug({
    slug: options.normalisedSlug,
    dataPageId: options.dataPageId,
    visibility: options.targetVisibility,
  });
}

/**
 * Debounces the slug check against the namespace the target audience implies.
 *
 * `targetVisibility` is a dependency because the two audiences have separate
 * slug namespaces: a name free among public data pages can be taken among the
 * workspace's, so moving the target has to re-run the check.
 */
export function useDebouncedSlugValidation(
  options: Readonly<DebouncedSlugValidationOptions>,
): void {
  const {
    dataPageId,
    normalisedSlug,
    targetVisibility,
    latestRequestRef,
    setLastValidatedSlug,
    setSlugValidationResult,
    validateSlug,
  } = options;
  useEffect(
    function validateNormalisedSlug() {
      if (!normalisedSlug) {
        latestRequestRef.current = undefined;
        setSlugValidationResult(undefined);
        setLastValidatedSlug(undefined);
        return;
      }
      const timeoutId = window.setTimeout(() => {
        _dispatchSlugValidation({
          dataPageId,
          normalisedSlug,
          targetVisibility,
          latestRequestRef,
          validateSlug,
        });
      }, SLUG_VALIDATION_DEBOUNCE_MS);
      return () => {
        window.clearTimeout(timeoutId);
      };
    },
    [
      dataPageId,
      normalisedSlug,
      targetVisibility,
      latestRequestRef,
      setLastValidatedSlug,
      setSlugValidationResult,
      validateSlug,
    ],
  );
}
