import { describe, expect, it } from "vitest";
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

  it.each(["", "ok", "2024", "NY", "Bogota", "no", "COVID-19", "总数總數"])(
    "is not sure about %j",
    (text) => {
      expect(getSupportedLocaleFromText(text)).toBeUndefined();
    },
  );
});
