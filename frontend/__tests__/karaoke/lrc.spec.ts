import { describe, expect, it } from "vitest";
import { looksLikeLRC, parseLRC, spreadPlain } from "../../src/ts/karaoke/lrc";

describe("karaoke lrc", () => {
  describe("parseLRC", () => {
    it("parses timed lines and ignores metadata", () => {
      const lines = parseLRC(
        "[ar:artist]\n[ti:title]\n[00:01.50]hello\n[01:02.00]world",
      );
      expect(lines).toEqual([
        { t: 1.5, text: "hello" },
        { t: 62, text: "world" },
      ]);
    });

    it("expands several time tags on one line and sorts them", () => {
      const lines = parseLRC("[00:09.00][00:01.00]chorus\n[00:05.00]verse");
      expect(lines.map((line) => [line.t, line.text])).toEqual([
        [1, "chorus"],
        [5, "verse"],
        [9, "chorus"],
      ]);
    });

    it("strips word tags and normalizes whitespace", () => {
      const [line] = parseLRC("[00:01.00]  one <00:01.50>two   three ");
      expect(line?.text).toBe("one two three");
    });

    it("applies the offset tag (positive = earlier)", () => {
      const [line] = parseLRC("[offset:+500]\n[00:02.00]hi");
      expect(line?.t).toBe(1.5);
    });

    it("keeps empty lines as instrumental breaks but collapses repeats", () => {
      const lines = parseLRC(
        "[00:01.00]a\n[00:02.00]\n[00:03.00]\n[00:04.00]b",
      );
      expect(lines.map((line) => line.text)).toEqual(["a", "", "b"]);
    });

    it("accepts mm:ss:xx timestamps", () => {
      const [line] = parseLRC("[00:03:25]x");
      expect(line?.t).toBeCloseTo(3.25);
    });
  });

  it("spreadPlain spreads lines evenly and skips blank ones", () => {
    const lines = spreadPlain("a\n\nb\n", 100);
    expect(lines).toHaveLength(2);
    expect(lines[0]?.t).toBeCloseTo(6);
    expect(lines[1]?.t).toBeCloseTo(50);
  });

  it("looksLikeLRC", () => {
    expect(looksLikeLRC("[00:01.00]hi")).toBe(true);
    expect(looksLikeLRC("just text")).toBe(false);
  });
});
