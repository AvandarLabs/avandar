import {
  compileTestManifest,
  getCompileIssues,
  LOCALES,
  VALID_YAML,
} from "@plugin-manifest/compileManifest/__tests__/compileManifest.fixtures.ts";
import { describe, expect, it } from "vitest";

const VIZ_YAML = `${VALID_YAML}  vizTypes:
    - id: epicurve
      title: "%viz.title%"
      icon: chart-histogram
      render: transform
      settings:
        - key: interval
          label: "%viz.interval%"
          control:
            kind: segmented
            options:
              - { value: day, label: "%viz.interval.day%" }
              - { value: week, label: "%viz.interval.week%" }
        - key: windowSize
          label: "%viz.windowSize%"
          control: { kind: number, unit: "%viz.windowSize.unit%" }
        - key: caption
          label: "%viz.caption%"
          control: { kind: text, placeholder: "%viz.caption.placeholder%" }
`;

const VIZ_EN_MESSAGES: Record<string, string> = {
  ...LOCALES.en,
  "viz.title": "Epidemic curve",
  "viz.interval": "Interval",
  "viz.interval.day": "Day",
  "viz.interval.week": "Week",
  "viz.windowSize": "Window",
  "viz.windowSize.unit": "days",
  "viz.caption": "Caption",
  "viz.caption.placeholder": "Add a caption",
};

function _omitVizMessage(key: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(VIZ_EN_MESSAGES).filter(([candidateKey]) => {
      return candidateKey !== key;
    }),
  );
}

const DATA_SLOT_YAML = VALID_YAML.replace(
  "contributes:",
  `permissions:
  - data:slots
dataSlots:
  cases:
    title: "%slot.cases.title%"
    description: "%slot.cases.description%"
    attributes:
      onsetDate:
        type: date
        title: "%slot.cases.onsetDate%"
contributes:`,
);

const DATA_SLOT_EN_MESSAGES: Record<string, string> = {
  ...LOCALES.en,
  "slot.cases.title": "Cases",
  "slot.cases.description": "The cases to chart.",
  "slot.cases.onsetDate": "Onset date",
};

function _omitDataSlotMessage(key: string): Record<string, string> {
  return Object.fromEntries(
    Object.entries(DATA_SLOT_EN_MESSAGES).filter(([candidateKey]) => {
      return candidateKey !== key;
    }),
  );
}

const CONTENT_YAML = `${VALID_YAML}  content:
    - id: provinces
      kind: dataset
      title: "%content.provinces.title%"
      description: "%content.provinces.description%"
      file: content/mz-adm1.csv
`;

const CONTENT_EN_MESSAGES: Record<string, string> = {
  ...LOCALES.en,
  "content.provinces.title": "Provinces",
  "content.provinces.description": "Province boundaries.",
};


describe("compileManifest contribution strings", () => {
  describe("viz type strings", () => {
    it.each([
      ["title", "viz.title"],
      ["setting label", "viz.windowSize"],
      ["option label", "viz.interval.week"],
      ["number unit", "viz.windowSize.unit"],
      ["text placeholder", "viz.caption.placeholder"],
    ])("requires a viz type's %s in locales/en.json", (_label, key) => {
      expect(
        getCompileIssues(() => {
          return compileTestManifest(VIZ_YAML, { en: _omitVizMessage(key) });
        }),
      ).toEqual([`"${key}" is referenced but missing from locales/en.json`]);
    });

    it("keeps every viz type string in the compiled strings", () => {
      const { strings } = compileTestManifest(VIZ_YAML, {
        en: VIZ_EN_MESSAGES,
      });
      expect(strings.en).toEqual({
        "plugin.name": "Epidemiology",
        "plugin.description": "Statistical tools.",
        "regression.linear.title": "Linear regression",
        "viz.title": "Epidemic curve",
        "viz.interval": "Interval",
        "viz.interval.day": "Day",
        "viz.interval.week": "Week",
        "viz.windowSize": "Window",
        "viz.windowSize.unit": "days",
        "viz.caption": "Caption",
        "viz.caption.placeholder": "Add a caption",
      });
    });
  });

  describe("content strings", () => {
    it.each([
      ["title", "content.provinces.title"],
      ["description", "content.provinces.description"],
    ])("requires a content item's %s in locales/en.json", (_label, key) => {
      const messages = { ...CONTENT_EN_MESSAGES };
      delete messages[key];
      expect(
        getCompileIssues(() => {
          return compileTestManifest(CONTENT_YAML, { en: messages });
        }),
      ).toEqual([`"${key}" is referenced but missing from locales/en.json`]);
    });
  });

  describe("data slot strings", () => {
    it.each([
      ["title", "slot.cases.title"],
      ["description", "slot.cases.description"],
      ["attribute title", "slot.cases.onsetDate"],
    ])("requires a data slot's %s in locales/en.json", (_label, key) => {
      expect(
        getCompileIssues(() => {
          return compileTestManifest(DATA_SLOT_YAML, {
            en: _omitDataSlotMessage(key),
          });
        }),
      ).toEqual([`"${key}" is referenced but missing from locales/en.json`]);
    });

    it("keeps every data slot string in the compiled strings", () => {
      const { strings } = compileTestManifest(DATA_SLOT_YAML, {
        en: DATA_SLOT_EN_MESSAGES,
      });
      expect(strings.en).toEqual({
        "plugin.name": "Epidemiology",
        "plugin.description": "Statistical tools.",
        "regression.linear.title": "Linear regression",
        "slot.cases.title": "Cases",
        "slot.cases.description": "The cases to chart.",
        "slot.cases.onsetDate": "Onset date",
      });
    });
  });
});
