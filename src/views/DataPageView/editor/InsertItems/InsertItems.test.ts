import { prop } from "@avandar/utils";
import { setupI18n } from "@lingui/core";
import { describe, expect, it } from "vitest";
import { DataPageDocument } from "$/models/DataPage/DataPageDocument/DataPageDocument";
import { SUPPORTED_LOCALES } from "@/i18n/locales";
import { InsertItems } from "@/views/DataPageView/editor/InsertItems/InsertItems";
import type { SupportedLocale } from "@/i18n/locales";
import type { Messages } from "@lingui/core";

function _find({
  query,
  translations = {},
}: {
  query: string;
  translations?: Readonly<Record<string, string>>;
}): string[] {
  return InsertItems.find({
    query,
    translate: ({ message = "" }) => {
      return translations[message] ?? message;
    },
  }).map(({ id }) => {
    return id;
  });
}

describe("InsertItems", () => {
  it.each(
    InsertItems.all.map((item) => {
      return [item.id, item] as const;
    }),
  )("makes a block that can be stored: %s", (_id, item) => {
    const document = {
      ...DataPageDocument.makeEmpty(),
      blocks: [item.makeBlock(), item.makeBlock()],
    };

    expect(DataPageDocument.getStorageProblems(document)).toEqual([]);
  });

  it("offers a chart with storable default settings", () => {
    const chart = InsertItems.all.find((item) => {
      return item.id === "chart";
    });
    expect(chart).toBeDefined();
    expect(chart?.makeBlock()).toMatchObject({ type: "gadget", kind: "chart" });
    expect(_find({ query: "chart" })).toContain("chart");
  });

  it("offers pictures in search", () => {
    expect(_find({ query: "photo" })).toContain("picture");
    expect(
      InsertItems.all
        .find(({ id }) => {
          return id === "picture";
        })
        ?.makeBlock(),
    ).toMatchObject({ type: "image", picture: null, alt: "" });
  });

  it("offers distinct warning and info callouts", () => {
    expect(_find({ query: "warning" })).toEqual(["warning"]);
    expect(_find({ query: "callout" })[0]).toBe("callout");
    expect(
      InsertItems.all
        .find(({ id }) => {
          return id === "callout";
        })!
        .makeBlock(),
    ).toMatchObject({ type: "container", surface: "info" });
    expect(
      InsertItems.all
        .find(({ id }) => {
          return id === "warning";
        })!
        .makeBlock(),
    ).toMatchObject({ type: "container", surface: "warning" });
  });

  it("offers everything before someone types", () => {
    expect(_find({ query: "" })).toHaveLength(InsertItems.all.length);
  });

  it("puts names that start with the search first", () => {
    expect(_find({ query: "li" })).toEqual([
      "bulletedList",
      "numberedList",
      "divider",
    ]);
    expect(_find({ query: "quo" })[0]).toBe("quote");
  });

  it("puts the item whose name is the search first", () => {
    expect(_find({ query: "Number" }).slice(0, 2)).toEqual([
      "number",
      "numberedList",
    ]);
  });

  it("matches a whole name in the reader's own language", () => {
    const spanish = { Number: "Número", "Numbered list": "Número de pasos" };

    expect(
      _find({ query: "número", translations: spanish }).slice(0, 2),
    ).toEqual(["number", "numberedList"]);
  });

  it("finds a name by several of its words", () => {
    expect(_find({ query: "Large head" })).toEqual(["heading1"]);
  });

  it.each([
    "write on map",
    "text on top",
    "picture",
    "overlay",
    "text box",
    "textbox",
    "caption",
    "label",
  ])("finds the canvas area by what people type: %s", (query) => {
    expect(_find({ query: query })).toContain("canvas");
  });

  it("lists the callouts first for a box", () => {
    expect(_find({ query: "box" }).slice(0, 2)).toEqual(["callout", "warning"]);
  });

  it("finds nothing for words that are not there", () => {
    expect(_find({ query: "xyz" })).toEqual([]);
  });
});

const LOCALE_CATALOGS: Record<
  SupportedLocale,
  () => Promise<{ messages: Messages }>
> = {
  en: () => {
    return import("@/i18n/locales/en/messages");
  },
  es: () => {
    return import("@/i18n/locales/es/messages");
  },
  fr: () => {
    return import("@/i18n/locales/fr/messages");
  },
  pt: () => {
    return import("@/i18n/locales/pt/messages");
  },
  sw: () => {
    return import("@/i18n/locales/sw/messages");
  },
  ar: () => {
    return import("@/i18n/locales/ar/messages");
  },
  "zh-Hans": () => {
    return import("@/i18n/locales/zh-Hans/messages");
  },
  "zh-Hant": () => {
    return import("@/i18n/locales/zh-Hant/messages");
  },
};

it("keeps every locale's search keywords free of punctuation separators", async () => {
  await Promise.all(
    SUPPORTED_LOCALES.map(async (locale) => {
      const { messages } = await LOCALE_CATALOGS[locale]();
      const localeI18n = setupI18n({
        locale,
        messages: { [locale]: messages },
      });
      InsertItems.all.forEach((item) => {
        expect(localeI18n._(item.keywords), locale).not.toMatch(/[,、／’']/);
      });
    }),
  );
});

it("finds callout and warning items by translated keywords in every non-English locale", async () => {
  const cases: Partial<
    Record<
      SupportedLocale,
      { both: string[]; callout: string[]; warning: string[]; label: string }
    >
  > = {
    es: {
      both: ["nota", "caja"],
      callout: [],
      warning: ["alerta"],
      label: "advertencia",
    },
    fr: {
      both: ["note", "boîte"],
      callout: ["info"],
      warning: ["alerte"],
      label: "avertissement",
    },
    pt: { both: ["nota"], callout: [], warning: ["alerta"], label: "aviso" },
    sw: {
      both: ["dokezo"],
      callout: ["taarifa"],
      warning: ["arifa"],
      label: "onyo",
    },
    "zh-Hans": {
      both: ["备注"],
      callout: ["信息", "高亮"],
      warning: [],
      label: "警告",
    },
    "zh-Hant": {
      both: ["備註"],
      callout: ["資訊", "醒目提示"],
      warning: [],
      label: "警告",
    },
    ar: { both: ["ملاحظة"], callout: [], warning: [], label: "تحذير" },
  };
  await Promise.all(
    SUPPORTED_LOCALES.filter((locale) => {
      return locale !== "en";
    }).map(async (locale) => {
      const { messages } = await LOCALE_CATALOGS[locale]();
      const localeI18n = setupI18n({
        locale,
        messages: { [locale]: messages },
      });
      const find = (query: string) => {
        return InsertItems.find({
          query,
          translate: localeI18n._.bind(localeI18n),
        }).map(({ id }) => {
          return id;
        });
      };
      const queries = cases[locale]!;
      queries.both.forEach((query) => {
        expect(find(query), `${locale}: ${query}`).toEqual(
          expect.arrayContaining(["callout", "warning"]),
        );
      });
      queries.callout.forEach((query) => {
        expect(find(query), `${locale}: ${query}`).toContain("callout");
      });
      queries.warning.forEach((query) => {
        expect(find(query), `${locale}: ${query}`).toContain("warning");
      });
      expect(find(queries.label)[0], locale).toBe("warning");
    }),
  );
});

it("finds the canvas area by translated keywords in every other locale", async () => {
  const queries: Record<Exclude<SupportedLocale, "en">, string[]> = {
    es: ["escribir en mapa", "leyenda"],
    fr: ["écrire sur carte", "légende"],
    pt: ["escrever no mapa", "legenda"],
    sw: ["andika kwenye ramani", "lebo"],
    ar: ["الكتابة على الخريطة", "تسمية"],
    "zh-Hans": ["地图上写字", "文本框"],
    "zh-Hant": ["地圖上寫字", "文字方塊"],
  };
  await Promise.all(
    SUPPORTED_LOCALES.filter((locale) => {
      return locale !== "en";
    }).map(async (locale) => {
      const { messages } = await LOCALE_CATALOGS[locale]();
      const localeI18n = setupI18n({
        locale,
        messages: { [locale]: messages },
      });
      queries[locale].forEach((query) => {
        const found = InsertItems.find({
          query,
          translate: localeI18n._.bind(localeI18n),
        }).map(prop("id"));
        expect(found, `${locale}: ${query}`).toContain("canvas");
      });
    }),
  );
});
