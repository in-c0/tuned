import { describe, expect, it } from "vitest";
import { noteText } from "../src/pages";

describe("noteText", () => {
  it("puts back a dash or an apostrophe lost in transit", () => {
    expect(noteText("in space and time \uFFFD up to 86%")).toBe("in space and time — up to 86%");
    expect(noteText("it\uFFFDs stable")).toBe("it’s stable");
  });
  it("never ends a capped note mid-word", () => {
    const sentence = `${"a".repeat(200)} done. `;
    expect(noteText((sentence + "this is the representation gameplay wants ".repeat(3)).slice(0, 280))).toBe(sentence.trim());
    expect(noteText("word ".repeat(70).slice(0, 278) + "wo")).toMatch(/word…$/);
  });
  it("leaves a finished or short note alone", () => {
    expect(noteText("short, no full stop")).toBe("short, no full stop");
    expect(noteText("x".repeat(279) + ".")).toBe("x".repeat(279) + ".");
  });
});
