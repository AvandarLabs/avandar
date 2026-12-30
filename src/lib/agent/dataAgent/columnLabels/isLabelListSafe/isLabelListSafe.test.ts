import { describe, expect, it } from "vitest";
import { PII_COLUMN_NAME_KEYWORDS } from "@/components/privacy/privacy-helpers/detectPii/detectPii";
import { isLabelListSafe } from "@/lib/agent/dataAgent/columnLabels/isLabelListSafe/isLabelListSafe";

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

  it.each(PII_COLUMN_NAME_KEYWORDS)(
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
    [["2026-01", "2026-02"]],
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
    ["a name with connectors", "Marlene de la Cruz"],
    ["a name with an initial", "J. Mamani"],
    ["a name in capitals", "JUAN MAMANI"],
    ["a given name alone", "fernanda"],
    ["an Arabic name", "محمد السيد"],
    ["a Chinese name", "王伟"],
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

  it("allows a label of 60 characters", () => {
    expect(_areLabelsSafe(["x".repeat(60)])).toBe(true);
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
