import { describe, expect, it } from "vitest";
import { getLanguageDetectionFromText } from "@/i18n/getSupportedLocaleFromText/getLanguageDetectionFromText";
import { getSupportedLocaleFromText } from "@/i18n/getSupportedLocaleFromText/getSupportedLocaleFromText";

describe("getSupportedLocaleFromText", () => {
  it.each([
    ["how many requests did we get each week?", "en"],
    ["make it monthly", "en"],
    ["which state had the most deaths", "en"],
    ["cuantas solicitudes nos llegaron cada semana?", "es"],
    ["donde hay mas puntos de acopio?", "es"],
    ["las que estan en revision, las recibidas y las que faltan", "es"],
    ["Ejecuté la consulta para ver las solicitudes por semana.", "es"],
    ["quantas solicitações recebemos por semana?", "pt"],
    ["onde há mais pontos de coleta?", "pt"],
    ["combien de demandes avons-nous reçues chaque semaine ?", "fr"],
    ["j'ai besoin d'un résumé", "fr"],
    ["tulipokea maombi mangapi kila wiki?", "sw"],
    ["كم عدد الطلبات التي وصلتنا كل أسبوع؟", "ar"],
    ["我们每周收到多少申请?", "zh-Hans"],
    ["我們每週收到多少申請?", "zh-Hant"],
  ])("reads %j as %s", (text, locale) => {
    expect(getSupportedLocaleFromText(text)).toBe(locale);
  });

  it("tells short Spanish and Portuguese lookalikes apart", () => {
    expect(getSupportedLocaleFromText("y por region?")).toBe("es");
    expect(getSupportedLocaleFromText("e por região?")).toBe("pt");
    expect(getSupportedLocaleFromText("cuantos casos tenemos en total")).toBe(
      "es",
    );
    expect(getSupportedLocaleFromText("quantos casos temos no total")).toBe(
      "pt",
    );
  });

  it("reads accents typed as separate marks the same as single letters", () => {
    expect(
      getSupportedLocaleFromText("há quantos pedidos?".normalize("NFD")),
    ).toBe("pt");
  });

  it.each([
    ["wie viele Anträge haben wir pro Woche bekommen?", "German"],
    ["quante richieste abbiamo ricevuto ogni settimana?", "Italian"],
    ["hoeveel aanvragen hebben we per week?", "Dutch"],
    ["berapa permintaan setiap minggu?", "Indonesian"],
    ["сколько заявок за неделю?", "Russian"],
    ["週に何件の申請がありましたか?", "Japanese"],
    ["매주 신청이 몇 건이었나요?", "Korean"],
    ["ہر ہفتے کتنی درخواستیں آئیں؟", "Urdu"],
  ])("has no locale for %j, which is %s", (text) => {
    expect(getSupportedLocaleFromText(text)).toBeUndefined();
  });

  it.each([
    "",
    "ok",
    "2024",
    "NY",
    "Bogota",
    "no",
    "COVID-19",
    "总数總數",
    "Los Angeles",
    "los angeles",
    "WA",
    "OS version breakdown",
    "El Paso cases",
    "Des Moines sales",
    "MA revenue",
    "MI cases",
    "gmail.com users",
    "sales plus tax",
    "Muñoz cases",
    "L'Oreal orders",
    "٢٠٢٤",
    "cases per week",
    "non-profit cases",
    "ER",
    "Dan",
    "Los Angeles, Las Vegas",
    "Los Angeles and Los Gatos",
    "Los Angeles, El Paso",
    "LA, MI",
    "WA, LA",
    "MA, DE, LA",
    "Des Moines, Des Plaines",
    "compare Los Angeles to Los Gatos",
    "El Paso, TX and Las Cruces, NM",
    "São Paulo sales",
    "De La Cruz",
  ])("is not sure about %j", (text) => {
    expect(getSupportedLocaleFromText(text)).toBeUndefined();
  });

  it("keeps a short Spanish question with a long cue word", () => {
    expect(getSupportedLocaleFromText("cuantas solicitudes hubo?")).toBe("es");
  });

  it("ignores isolated non-Latin names inside an English question", () => {
    expect(
      getSupportedLocaleFromText("How many visits did أحمد have last month?"),
    ).toBe("en");
    expect(
      getSupportedLocaleFromText(
        "Which customers bought 个人 plan and how much did they spend?",
      ),
    ).toBe("en");
    expect(
      getSupportedLocaleFromText(
        "How many visits did 田中さん have last month?",
      ),
    ).toBe("en");
    expect(getSupportedLocaleFromText("显示 sales dashboard 的数据")).toBe(
      "zh-Hans",
    );
  });

  it("ignores Arabic-Indic numerals while still recognizing Arabic letters", () => {
    expect(
      getSupportedLocaleFromText("How many cases did we get in ٢٠٢٤?"),
    ).toBe("en");
    expect(getSupportedLocaleFromText("٢٠٢٤")).toBeUndefined();
    expect(getSupportedLocaleFromText("كم عدد الطلبات في ٢٠٢٤؟")).toBe("ar");
  });

  it("distinguishes unsupported languages from inconclusive text", () => {
    expect(
      getLanguageDetectionFromText("wie viele Anträge haben wir?"),
    ).toEqual({ kind: "unsupported" });
    expect(
      getLanguageDetectionFromText(
        "quante richieste abbiamo ricevuto ogni settimana?",
      ),
    ).toEqual({ kind: "unsupported" });
    expect(
      getLanguageDetectionFromText("週に何件の申請がありましたか?"),
    ).toEqual({ kind: "unsupported" });
    expect(getLanguageDetectionFromText("東京の人口")).toEqual({
      kind: "unsupported",
    });
    expect(getLanguageDetectionFromText("매주 신청이 몇 건이었나요?")).toEqual({
      kind: "unsupported",
    });
    expect(
      getLanguageDetectionFromText("ہر ہفتے کتنی درخواستیں آئیں؟"),
    ).toEqual({ kind: "unsupported" });
    expect(getLanguageDetectionFromText("сколько заявок за неделю?")).toEqual({
      kind: "unsupported",
    });

    expect(getLanguageDetectionFromText("ok 2024")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Los Angeles")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("٢٠٢٤")).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("总数總數")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("每月")).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("cases per week")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("ER")).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("Dan")).toEqual({ kind: "unknown" });

    expect(getLanguageDetectionFromText("cuantas solicitudes hubo?")).toEqual({
      kind: "supported",
      locale: "es",
    });
  });

  it("keeps Spanish prose that mentions a capitalized city name and keeps French elisions before acronyms", () => {
    expect(getSupportedLocaleFromText("Los casos de Los Ángeles")).toBe("es");
    expect(getSupportedLocaleFromText("y por region?")).toBe("es");
    expect(getSupportedLocaleFromText("Envoyer à l'IA ?")).toBe("fr");
    expect(getSupportedLocaleFromText("Annuler la modification de l’URL")).toBe(
      "fr",
    );
  });

  it("treats shared English words per, non, die and ER codes without classifying them as unsupported", () => {
    expect(
      getLanguageDetectionFromText("visits per patient per month"),
    ).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("ER visits per month")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("cases per month per clinic")).toEqual({
      kind: "unknown",
    });
    expect(
      getLanguageDetectionFromText("non-emergency visits per week"),
    ).toEqual({ kind: "unknown" });
    expect(
      getLanguageDetectionFromText("what about ER visits per month?"),
    ).toEqual({ kind: "supported", locale: "en" });
    expect(getLanguageDetectionFromText("patients who die per month")).toEqual({
      kind: "unknown",
    });
    expect(
      getLanguageDetectionFromText("quante richieste per settimana?"),
    ).toEqual({ kind: "unsupported" });
    expect(
      getLanguageDetectionFromText("wie viele Anträge haben wir?"),
    ).toEqual({ kind: "unsupported" });
  });

  it("keeps ambiguous technical and Italian phrases inconclusive while detecting Scandinavian prose", () => {
    const ambiguousPhrases = [
      "CO2e per employee",
      "kg CO2e per shipment",
      "CO₂e per passenger",
      "e‑commerce orders per month",
      "e coli cases per month",
      "hepatitis e cases per month",
      "hep e cases per week",
      "Non vedo la mappa",
      "La colonna non esiste",
      "Il grafico non è corretto",
      "Perché non vedo la mappa?",
      ", 1 non appliqué",
      ", 3 non appliqués",
    ];
    ambiguousPhrases.forEach((text) => {
      expect(getLanguageDetectionFromText(text), text).toEqual({
        kind: "unknown",
      });
    });
    const unsupportedPhrases = [
      "Hva er omsetningen i Oslo i år?",
      "Hva er salget i Oslo i år?",
      "Hvad er omsætningen i København i år?",
      "er visits vs er admissions",
    ];
    unsupportedPhrases.forEach((text) => {
      expect(getLanguageDetectionFromText(text), text).toEqual({
        kind: "unsupported",
      });
    });
  });

  it("classifies dominant unsupported-script prose as unsupported even with an embedded Chinese or Arabic name", () => {
    expect(
      getLanguageDetectionFromText("Сколько заказов из 北京 за месяц?"),
    ).toEqual({ kind: "unsupported" });
    expect(
      getLanguageDetectionFromText("Сколько заказов из 中国 за месяц?"),
    ).toEqual({ kind: "unsupported" });
    expect(
      getLanguageDetectionFromText("Сколько раз أحمد приходил за месяц?"),
    ).toEqual({ kind: "unsupported" });
    expect(
      getLanguageDetectionFromText("Сколько заказов из 田中さん за месяц?"),
    ).toEqual({ kind: "unsupported" });
    expect(getLanguageDetectionFromText("Сколько раз 个人?")).toEqual({
      kind: "unknown",
    });
  });

  it("keeps ambiguous Italian and English requests unknown while detecting German", () => {
    expect(
      getLanguageDetectionFromText("Mostrami i dati per mese e per regione"),
    ).toEqual({ kind: "unknown" });
    expect(
      getLanguageDetectionFromText(
        "Vergleiche die Kosten in Berlin und die Kosten in Hamburg",
      ),
    ).toEqual({ kind: "unsupported" });
    expect(getLanguageDetectionFromText("show sales in Düsseldorf")).toEqual({
      kind: "supported",
      locale: "en",
    });
    expect(
      getLanguageDetectionFromText("visits per patient per month"),
    ).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("patients who die per month")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("patients who die in 2024")).toEqual({
      kind: "supported",
      locale: "en",
    });
    expect(getLanguageDetectionFromText("cases in Texas per month")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("e-mail per day")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("e-commerce orders per month")).toEqual(
      { kind: "unknown" },
    );
    expect(getLanguageDetectionFromText("non-profit e-commerce")).toEqual({
      kind: "unknown",
    });
    expect(
      getLanguageDetectionFromText("cases per week, e.g. clinics"),
    ).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("non-urgent, i.e. routine")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Plan E per month")).toEqual({
      kind: "unknown",
    });
  });

  it("keeps short French follow-ups with non from switching to English", () => {
    expect(getLanguageDetectionFromText("Non, plus court.")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Non, plus simple.")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Non, plus détaillé.")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Non, par e-mail")).toEqual({
      kind: "unknown",
    });
    expect(
      getLanguageDetectionFromText("non-emergency visits per week"),
    ).toEqual({ kind: "unknown" });
  });

  it("keeps lowercase er follow-ups inconclusive without misclassifying German or Norwegian as English", () => {
    expect(getLanguageDetectionFromText("er visits per month")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("avg er visits per day")).toEqual({
      kind: "unknown",
    });
    expect(
      getLanguageDetectionFromText("what about er visits per month?"),
    ).toEqual({ kind: "unknown" });
    expect(getLanguageDetectionFromText("Hat er in Berlin gewohnt?")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Hva er i tabellen?")).toEqual({
      kind: "unknown",
    });
    expect(getLanguageDetectionFromText("Hvor mange saker er det?")).toEqual({
      kind: "unsupported",
    });
    expect(getLanguageDetectionFromText("Wie viele Fälle hat er?")).toEqual({
      kind: "unsupported",
    });
  });

  it("recognizes English questions opening with Can I, Do I, and Did I while keeping proper-name lists inconclusive", () => {
    expect(getSupportedLocaleFromText("Can I export cases?")).toBe("en");
    expect(getSupportedLocaleFromText("Can I see open cases?")).toBe("en");
    expect(getSupportedLocaleFromText("Do I need consent?")).toBe("en");
    expect(getSupportedLocaleFromText("Did I miss anything?")).toBe("en");
    expect(getSupportedLocaleFromText("Can I export the cases?")).toBe("en");
    expect(getSupportedLocaleFromText("Los Angeles, El Paso")).toBeUndefined();
    expect(getSupportedLocaleFromText("De La Cruz")).toBeUndefined();
  });
});
