import { Button, Stack, Text } from "@mantine/core";
import { useEffect, useRef, useState } from "react";
import { getSampleGadgetLabel } from "@/views/DataPageView/gadgets/SampleGadget/getSampleGadgetLabel";
import type { GadgetBodyProps } from "@/views/DataPageView/gadgets/GadgetView.types";
import type { ReactNode } from "react";

/**
 * Shows how often it was drawn and how often it was pressed. Browser tests
 * read both to prove that editing around a gadget leaves it alone.
 */
export function SampleGadget({ block }: GadgetBodyProps): ReactNode {
  const label = getSampleGadgetLabel(block.settings);
  const drawCount = useRef<HTMLSpanElement>(null);
  const [pressCount, setPressCount] = useState(0);
  useEffect(function incrementDrawCount() {
    const element = drawCount.current;
    if (element) {
      element.textContent = String(Number(element.textContent) + 1);
    }
  });
  return (
    <Stack h="100%" p="md" gap="xs" bg="neutral.0" align="flex-start">
      {label ? (
        <Text size="sm" fw={500}>
          {label}
        </Text>
      ) : null}
      <Text size="sm">
        {`Sample ${block.id}. Drawn `}
        <span ref={drawCount} data-draw-count="" />
        {" times."}
      </Text>
      <Button
        variant="default"
        size="compact-sm"
        onClick={() => {
          setPressCount(pressCount + 1);
        }}
      >
        {`Pressed ${pressCount} times`}
      </Button>
    </Stack>
  );
}
