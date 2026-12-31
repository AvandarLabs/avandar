import { describe, expect, it, vi } from "vitest";
import * as PiiDetection from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { isLabelListSafe } from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/isLabelListSafe";
import { looksLikePersonName } from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/looksLikePersonName";

const STATUSES = ["Atendida", "Cerrada", "En revisión", "Recibida"];

function _isNameSafe(columnName: string): boolean {
  return isLabelListSafe({ columnName, labels: STATUSES, filledCount: 90 });
}

function _areLabelsSafe(labels: readonly string[]): boolean {
  return isLabelListSafe({ columnName: "Tipo", labels, filledCount: 90 });
}

describe("isLabelListSafe", () => {
  it.each([
    ["en", "Status"],
    ["en", "Priority"],
    ["en", "Request type"],
    ["en", "Region"],
    ["es", "Estado"],
    ["es", "Tipo de solicitud"],
    ["es", "Región"],
    ["es", "Provincia"],
    ["es", "Distrito"],
    ["es", "Prioridad"],
    ["fr", "Statut"],
    ["fr", "Catégorie"],
    ["pt", "Situação"],
    ["pt", "Município"],
    ["sw", "Hali"],
    ["sw", "Aina ya ombi"],
    ["sw", "Mkoa"],
    ["ar", "الحالة"],
    ["ar", "نوع الطلب"],
    ["ar", "المدينة"],
    ["zh-Hans", "状态"],
    ["zh-Hans", "类型"],
    ["zh-Hans", "地区"],
    ["zh-Hant", "狀態"],
    ["zh-Hant", "類型"],
  ])("allows a category column named in %s: %s", (_locale, columnName) => {
    expect(_isNameSafe(columnName)).toBe(true);
  });

  it.each([
    ["en", "Beneficiary"],
    ["en", "Assigned to (staff)"],
    ["en", "Home Address"],
    ["en", "Case ID"],
    ["en", "Notes"],
    ["es", "Responsables"],
    ["es", "Solicitante"],
    ["es", "Direcciones"],
    ["es", "Teléfono"],
    ["es", "DNI"],
    ["es", "Género"],
    ["es", "Descripción"],
    ["es", "Observaciones"],
    ["es", "correoElectronico"],
    ["fr", "Prénom"],
    ["fr", "Adresse"],
    ["fr", "État de santé"],
    ["fr", "Commentaires"],
    ["pt", "Endereço"],
    ["pt", "Responsável"],
    ["pt", "Data de nascimento"],
    ["pt", "Observações"],
    ["sw", "Jina la mteja"],
    ["sw", "Anwani"],
    ["sw", "Namba ya simu"],
    ["sw", "Maoni"],
    ["ar", "المسؤول"],
    ["ar", "العنوان"],
    ["ar", "رقم الهاتف"],
    ["ar", "ملاحظات"],
    ["zh-Hans", "负责人"],
    ["zh-Hans", "联系电话"],
    ["zh-Hans", "备注"],
    ["zh-Hant", "負責人"],
    ["zh-Hant", "聯絡地址"],
    ["zh-Hant", "備註"],
  ])("withholds a private column named in %s: %s", (_locale, columnName) => {
    expect(_isNameSafe(columnName)).toBe(false);
  });

  it.each(PiiDetection.PII_COLUMN_NAME_KEYWORDS)(
    "withholds a column whose name holds the keyword %s",
    (keyword) => {
      expect(_isNameSafe(keyword)).toBe(false);
      expect(_isNameSafe(`x${keyword}x`)).toBe(false);
    },
  );

  it.each([
    [["En revisión", "Recibida", "Requiere información"]],
    [["Not Started", "In Progress", "On Hold"]],
    [["Centro Comunitario", "Puntos de Acopio", "Food Assistance"]],
    [["2024-2025", "2025-2026"]],
    [["2024\u20112025", "2025\u20132026"]],
    [["2026-01", "2026-02"]],
    [["2026\u201101", "2026\u201302"]],
    [["2026\u201101\u201115", "2026\u201302\u201315"]],
    [["1.5", "2.75", "3.0"]],
    [["18 - 25", "26 - 40", "41+"]],
    [["ALTA", "MEDIA", "BAJA"]],
    [["مفتوح", "مغلق"]],
    [["待处理", "已完成"]],
  ])("allows ordinary labels: %j", (labels) => {
    expect(_areLabelsSafe(labels)).toBe(true);
  });

  it.each([
    ["a full name", "Rosa Quispe"],
    ["a name with a composed accent", "Rosa Pérez"],
    ["a name with a decomposed accent", "Rosa Pe\u0301rez"],
    ["a name with connectors", "Marlene de la Cruz"],
    ["a name with an initial", "J. Mamani"],
    ["a name in capitals", "JUAN MAMANI"],
    ["a given name alone", "fernanda"],
    ["an Arabic name", "محمد السيد"],
    ["a Chinese name", "王伟"],
    ["a Chinese given name", "小明"],
    ["a separately written Chinese full name", "王 小明"],
    ["a one-character Chinese given name", "伟"],
    ["an email address", "ayuda@example.org"],
    ["a handle", "@ayuda"],
    ["a web address", "www.example.org"],
    ["a bare web address", "example.org"],
    ["a country-code web address", "example.co.uk"],
    ["a short country-code web address", "example.pe"],
    ["a modern web suffix", "example.technology"],
    ["a Unicode web address", "例子.公司"],
    ["a phone number", "+51 987 654 321"],
    ["a short phone number", "555-0123"],
    ["a phone number with a non-breaking hyphen", "555\u20110123"],
    ["a phone number with an en dash", "555\u20130123"],
    ["an ID in dotted groups", "12.345.678-9"],
    ["six digits in a row", "Caso 104882"],
    ["Arabic digits", "٠١٢٣٤٥٦٧"],
    ["a line break", "Zona norte\nPiso 2"],
    ["a Unicode line separator", "zona norte\u2028piso 2"],
    ["a Unicode paragraph separator", "zona norte\u2029piso 2"],
    ["more than 60 characters", "x".repeat(61)],
  ])("withholds the whole list for %s", (_reason, label) => {
    expect(_areLabelsSafe(["Abierta", label])).toBe(false);
  });

  it.each([
    ["Dra. Rosa Quispe", false],
    ["dra. Rosa Quispe", false],
    ["Dr. Nerea de la Cruz", false],
    ["Ing. Mamani", false],
    ["Sr. Mamani", false],
    ["Lic. Quispe", false],
    ["Mr. Huanca", false],
    ["Mme. Quispe", false],
    ["Eng. Mamani", false],
    ["Rosa Quispe (Lima)", false],
    ["Rosa Quispe [Lima]", false],
    ["Dra. Rosa Quispe (Lima)", false],
    ["Rosa Quispe - Trabajo Social", false],
    ["Rosa Quispe – Lima", false],
    ["Ing. Mamani - Obras", false],
    ["Nerea Huanca, MD", false],
    ["Rosa Quispe & Nerea Huanca", false],
    ["Rosa Quispe / Nerea Huanca", false],
    ["Rosa Quispe; Nerea Huanca", false],
    ["Dra. Quispe & Dr. Huanca", false],
    ["Fase Final (Urgente)", false],
    ["En revisión", true],
    ["Requiere información", true],
    ["Requiere información - Lima", true],
    ["Prof. Services", true],
    ["Dpto. Lima", true],
    ["Alta (urgente)", true],
    ["Centro Comunitario (Lima)", true],
    ["Housing - Rent Relief", true],
    ["Lima - Callao", true],
    ["Fase 2", true],
    ["Tipo 2 Especial", true],
    ["Primer Trimestre 2026", true],
    ["Zona Norte 2", true],
    ["Agua & Saneamiento", true],
    ["Mental Health & Substance Use", true],
    ["Clothing / Household Goods", true],
    ["N/A", true],
  ])(
    "classifies %j as shareable=%s under Atendido por",
    (label, isShareable) => {
      expect(
        isLabelListSafe({
          columnName: "Atendido por",
          labels: [label],
          filledCount: 90,
        }),
      ).toBe(isShareable);
    },
  );

  it.each([
    ["Quispe, Rosa (Lima)", false],
    ["Quispe, Rosa [Lima]", false],
    ["Quispe, Rosa - Lima", false],
    ["Quispe, Rosa – Lima", false],
    ["Quispe, Rosa, MD", false],
    ["Quispe, R. (Lima)", false],
    ["Johnson, Tyler (HR)", false],
    ["Quispe, Rosa (Lima, Cusco)", false],
    ["Quispe, Rosa (Lima) - Obras", false],
    ["Quispe, Rosa (Lima) & Huanca, Nerea (Cusco)", false],
    ["Quispe, Rosa (Lima) & Centro Comunitario", false],
    ["Rosa Quispe (Lima) & Centro Comunitario", false],
    ["Abg. Rosa Quispe", false],
    ["abg. Rosa Quispe", false],
    ["Psic. Rosa Quispe", false],
    ["Lcda. Rosa Quispe", false],
    ["Mtra. Rosa Quispe", false],
    ["T.S. Rosa Quispe", false],
    ["Prof. Dr. Quispe", false],
    ["Prof. Dr. Rosa Quispe", false],
    ["Sr. Ing. Mamani", false],
    ["Abg. Rosa Quispe (Lima)", false],
    ["Abg. Quispe, Rosa (Lima)", false],
    ["Abg. Rosa Quispe & Abg. Nerea Huanca", false],
    ["Dr.Quispe", false],
    ["Lima, Cusco (regional)", false],
    ["Madrid, Sevilla - Norte", false],
    ["Lima, Cusco, NORTE", false],
    ["Ropa, Calzado (usado)", false],
    ["Urb. Los Olivos", false],
    ["Dpto. Madre de Dios", false],
    ["Educ. Primaria Completa", false],
    ["Alta (Lima, Cusco)", true],
    ["Centro Comunitario (Lima, Cusco)", true],
    ["Lima - Callao, Ventanilla", true],
    ["Korea, North", true],
    ["Austin, TX (remote)", true],
    ["Food, Clothing (used)", true],
    ["Ropa, Calzado & Kits (usado)", true],
    ["Salud, educación (niñez)", true],
    ["1. Primera Etapa", true],
    ["St. Louis", true],
    ["Dept. of Health", true],
    ["Dpto. Lima", true],
    ["Prof. Services", true],
    ["Serv. Social", true],
    ["Enf. Crónica", true],
    ["Rev. Final", true],
    ["Psic. Infantil", true],
  ])(
    "classifies %j with an ordinary label as shareable=%s under Atendido por",
    (label, isShareable) => {
      expect(
        isLabelListSafe({
          columnName: "Atendido por",
          labels: [label, "Recibida"],
          filledCount: 30,
        }),
      ).toBe(isShareable);
    },
  );

  it("finds no name in 60 commas", () => {
    expect(looksLikePersonName(",".repeat(60))).toBe(false);
  });

  it("allows a label of 60 characters", () => {
    expect(_areLabelsSafe(["x".repeat(60)])).toBe(true);
  });

  it("withholds an overlong label before inspecting values for PII", () => {
    const detector = vi.spyOn(PiiDetection, "detectPii");

    try {
      expect(_areLabelsSafe(["Abierta", "x".repeat(61)])).toBe(false);
      expect(detector).not.toHaveBeenCalled();
    } finally {
      detector.mockRestore();
    }
  });

  it("keeps the stored spelling of canonically equivalent labels", () => {
    const labels = Object.freeze(["En revisión", "En revisio\u0301n"]);

    expect(_areLabelsSafe(labels)).toBe(true);
    expect(labels).toEqual(["En revisión", "En revisio\u0301n"]);
  });

  it("withholds a list of more than 30 labels", () => {
    const labels = Array.from({ length: 31 }, (_value, index) => {
      return `Grupo ${index}`;
    });

    expect(
      isLabelListSafe({ columnName: "Tipo", labels, filledCount: 900 }),
    ).toBe(false);
  });

  it("withholds labels that exceed half of the filled cells", () => {
    const check = (filledCount: number): boolean => {
      return isLabelListSafe({
        columnName: "Tipo",
        labels: ["A", "B", "C"],
        filledCount,
      });
    };

    expect(check(6)).toBe(true);
    expect(check(5)).toBe(false);
  });

  it("has no list to offer for a column with no labels", () => {
    expect(_areLabelsSafe([])).toBe(false);
  });
});
