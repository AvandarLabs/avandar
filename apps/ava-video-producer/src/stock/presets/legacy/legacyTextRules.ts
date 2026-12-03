import type { StockSemanticRule } from "../../contracts/StockContract.types";
import type { LegacyStockPresetId } from "../../registry/legacyStockEntry";

/** Exact fixed-slot predicates supplement structural character limits. */
export const LEGACY_TEXT_RULES: Record<
  LegacyStockPresetId,
  StockSemanticRule[]
> = {
  "network-graph": [
    {
      id: "fixed-text-slot-1",
      paths: ["nodes.*.label"],
      description:
        "The effective scoped theme must fit each label within 150px at its actual label role and size. The classic reference is Arial at 18px, using sum ceil(fontSize * advance) per Unicode code point and 1.1em for unmapped code points. This frozen width estimate is independent of the paint role.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["nodes.*.detail"],
      description:
        "The effective scoped theme must fit each present detail within 170px at its actual detail role and size. An omitted optional detail has no slot. The classic reference is Arial at 12px, using sum ceil(fontSize * advance) per Unicode code point and 1.1em for unmapped code points. This frozen width estimate differs from actual Courier ink.",
    },
  ],
  "node-traversal": [
    {
      id: "fixed-text-slot-1",
      paths: ["nodes.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 18px with a width limit of 150px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["nodes.*.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 12px with a width limit of 170px. An omitted optional detail has no text to measure. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "radial-network": [
    {
      id: "fixed-text-slot-1",
      paths: ["hub.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 25px with a width limit of 116px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["hub.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 12px with a width limit of 116px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["spokes.*"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 18px with a width limit of 140px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "plexus-field": [
    {
      id: "fixed-text-slot-1",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 22px with a width limit of 832px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "orbital-system": [
    {
      id: "fixed-text-slot-1",
      paths: ["bodies.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 12px with a width limit of 100px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "source-merge": [
    {
      id: "fixed-text-slot-1",
      paths: ["sources.*.name"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 21px with a width limit of 127px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["sources.*.kind"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Courier at 13px with a width limit of 40px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["destination.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 25px with a width limit of 194px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-4",
      paths: ["destination.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 16px with a width limit of 194px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "data-pipeline": [
    {
      id: "fixed-text-slot-1",
      paths: ["stages.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 22px with a width limit of 152px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["stages.*.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 15px with a width limit of 152px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 32px with a width limit of 832px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "schema-mapping": [
    {
      id: "fixed-text-slot-1",
      paths: ["mappings.*.source"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Courier at 17px with a width limit of 240px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["mappings.*.target"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Courier at 17px with a width limit of 152px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["mappings.*.type"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Courier at 12px with a width limit of 60px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-4",
      paths: ["sourceLabel"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 23px with a width limit of 246px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-5",
      paths: ["targetLabel"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 23px with a width limit of 246px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "packet-stream": [
    {
      id: "fixed-text-slot-1",
      paths: ["lanes.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Courier at 16px with a width limit of 150px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 29px with a width limit of 832px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "event-bus": [
    {
      id: "fixed-text-slot-1",
      paths: ["producers.*"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 21px with a width limit of 100px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["subscribers.*"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 21px with a width limit of 100px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size. The historical classic reference uses Arial at 14px with a width limit of 650px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "code-focus": [
    {
      id: "fixed-text-slot-1",
      paths: ["title"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 14px with a width limit of 700px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["footer"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 13px with a width limit of 738px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["lines.*.*.text"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 21px with a width limit of 718px. Concatenate each line’s token text without separators. The joined line also has at most 54 UTF-16 code units. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
  ],
  "terminal-type": [
    {
      id: "fixed-text-slot-1",
      paths: ["command"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 22px with a width limit of 730px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["steps.*.text"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 21px with a width limit of 621px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["steps.*.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 16px with a width limit of 45px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-4",
      paths: ["response"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 20px with a width limit of 732px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
    {
      id: "fixed-text-slot-5",
      paths: ["title"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 14px with a width limit of 700px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
  ],
  "scan-lines": [
    {
      id: "fixed-text-slot-1",
      paths: ["fields.*"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Courier at 18px with a width limit of 220px. Sum ceil(fontSize * advance) per Unicode code point. Courier ASCII and right-arrow advances are 0.601em, all others 1.1em.",
    },
  ],
  "bar-race": [
    {
      id: "fixed-text-slot-1",
      paths: ["bars.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 23px with a width limit of 113px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 29px with a width limit of 832px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "line-trace": [
    {
      id: "fixed-text-slot-1",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 29px with a width limit of 832px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["seriesLabel"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 15px with a width limit of 105px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["referenceLabel"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 15px with a width limit of 170px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "metric-counter": [
    {
      id: "fixed-text-slot-1",
      paths: ["label"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 20px with a width limit of 620px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["value", "unit"],
      description:
        'The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 103px with a width limit of 624px. Measure value.toLocaleString("en-US") followed immediately by the complete unit. An empty unit is permitted. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.',
    },
  ],
  "dot-matrix": [
    {
      id: "fixed-text-slot-1",
      paths: ["groups.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 17px with a width limit of 124px, applied to the label alone. Generic measures the joined count, space and label in the actual legend role. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 31px with a width limit of 620px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["cohortLabel"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 15px with a width limit of 148px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "stagger-cards": [
    {
      id: "fixed-text-slot-1",
      paths: ["cards.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 26px with a width limit of 214px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["cards.*.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 16px with a width limit of 190px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["heading"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 31px with a width limit of 832px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "word-reveal": [
    {
      id: "fixed-text-slot-1",
      paths: ["words.0.word"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 91px with a width limit of 232px. Apply only to the authored word at this positional mask. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["words.1.word"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 91px with a width limit of 236px. Apply only to the authored word at this positional mask. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-3",
      paths: ["words.2.word"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 137px with a width limit of 414px. Apply only to the authored word at this positional mask. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
  "status-cycle": [
    {
      id: "fixed-text-slot-1",
      paths: ["states.*.label"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 37px with a width limit of 398px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
    {
      id: "fixed-text-slot-2",
      paths: ["states.*.detail"],
      description:
        "The effective scoped theme must fit the actual painted role and size within its declared local bounds. The historical classic reference uses Arial at 18px with a width limit of 398px. Sum ceil(fontSize * advance) per Unicode code point. Use the conservative Arial regular/600-weight advance table, with 1.1em for unmapped code points.",
    },
  ],
};
