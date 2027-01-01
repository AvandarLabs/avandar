import { describe, expect, it } from "vitest";
import { isHeaderPartOn, setHeaderPart } from "./HeaderPartHelpers";

describe("header parts", () => {
  it("turns parts on and removes them while preserving the title", () => {
    const header = { title: "Title" };
    expect(setHeaderPart(header, { part: "cover", isOn: true })).toEqual({
      ...header,
      cover: { picture: null, alt: "" },
    });
    expect(setHeaderPart(header, { part: "subtitle", isOn: true })).toEqual({
      ...header,
      subtitle: "",
    });
    expect(setHeaderPart(header, { part: "byline", isOn: true })).toEqual({
      ...header,
      author: "",
      date: "",
    });
    expect(
      setHeaderPart(
        { ...header, author: "A", date: "D" },
        { part: "byline", isOn: false },
      ),
    ).toEqual(header);
    expect(isHeaderPartOn({ ...header, date: "" }, "byline")).toBe(true);
  });
  it("restores an author and adds the missing date when re-enabled", () => {
    const restored = { title: "Title", author: "A" };
    const off = setHeaderPart(restored, { part: "byline", isOn: false });
    expect(
      setHeaderPart(off, { part: "byline", isOn: true, restored }),
    ).toEqual({ title: "Title", author: "A", date: "" });
  });
  it("restores a removed picture", () => {
    const cover = { picture: null, alt: "Description" };
    expect(
      setHeaderPart(
        { title: "Title" },
        { part: "cover", isOn: true, restored: { cover } },
      ).cover,
    ).toEqual(cover);
  });
});
