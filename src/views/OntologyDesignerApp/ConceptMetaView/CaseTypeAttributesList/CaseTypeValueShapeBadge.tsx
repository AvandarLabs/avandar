import { Trans } from "@lingui/react/macro";
import { Badge } from "@mantine/core";
import { match } from "ts-pattern";
import { ConceptAttribute } from "$/models/ontology/ConceptAttribute/ConceptAttribute";
import { useBucketGrainLabels } from "@/components/caseFields/useBucketGrainLabels/useBucketGrainLabels";
import type { Concept } from "$/models/ontology/Concept/Concept";
import type { ReactNode } from "react";

type Attribute = NonNullable<Concept.T<"Full">["attributes"]>[number];

type Props = {
  attribute: Attribute;
};

/**
 * Says how many values a field keeps when it keeps more than one: "Every
 * value" for a list, or its period, such as "Per month". A single value
 * shows nothing. Rendered by `CaseTypeAttributeChips`.
 */
export function CaseTypeValueShapeBadge({
  attribute,
}: Readonly<Props>): ReactNode {
  const grainLabels = useBucketGrainLabels();
  return match(ConceptAttribute.getValueShape(attribute))
    .with("single", () => {
      return null;
    })
    .with("list", () => {
      return (
        <Badge variant="light" color="neutral" size="sm">
          <Trans>Every value</Trans>
        </Badge>
      );
    })
    .with("bucketed_list", () => {
      return attribute.bucketGrain ? (
        <Badge variant="light" color="neutral" size="sm">
          {grainLabels[attribute.bucketGrain].perPeriod}
        </Badge>
      ) : null;
    })
    .exhaustive();
}
