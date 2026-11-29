import { describe, expect, it } from "vitest";
import {
  KaraokeEngine,
  normalizeKey,
  normalizeLyric,
} from "../../src/ts/karaoke/engine";
import { parseLRC } from "../../src/ts/karaoke/lrc";

function typeAll(engine: KaraokeEngine, text: string): void {
  for (const key of text) engine.key(key);
}

describe("karaoke engine", () => {
  describe("normalizeLyric", () => {
    it("easy mode drops case and punctuation, folds ё and apostrophes", () => {
      expect(normalizeLyric("Hello, World’s! Ёлка", true)).toBe(
        "hello world's елка",
      );
    });

    it("strict mode keeps case and punctuation", () => {
      expect(normalizeLyric("Hello,   World’s!", false)).toBe(
        "Hello, World's!",
      );
    });
  });

  it("normalizeKey folds typographic apostrophes and case in easy mode", () => {
    expect(normalizeKey("’", true)).toBe("'");
    expect(normalizeKey("Ё", true)).toBe("е");
    expect(normalizeKey("A", false)).toBe("A");
  });

  it("follows the active line by time", () => {
    const engine = new KaraokeEngine(
      parseLRC("[00:01.00]one\n[00:03.00]two"),
      5,
      true,
    );
    expect(engine.update(0.5)).toBe(false);
    expect(engine.active).toBe(-1);
    expect(engine.update(1.2)).toBe(true);
    expect(engine.current?.target).toBe("one");
    engine.update(3.5);
    expect(engine.current?.target).toBe("two");
  });

  it("stops on a wrong letter and counts the error", () => {
    const engine = new KaraokeEngine(parseLRC("[00:00.00]abc"), 5, true);
    engine.update(0);
    expect(engine.key("a")).toBe("ok");
    expect(engine.key("x")).toBe("err");
    expect(engine.current?.pos).toBe(1);
    expect(engine.current?.errAt.has(1)).toBe(true);
    expect(engine.key("b")).toBe("ok");
    expect(engine.errors).toBe(1);
    expect(engine.correct).toBe(2);
  });

  it("ignores a stray space at the start of a line", () => {
    const engine = new KaraokeEngine(parseLRC("[00:00.00]ab"), 5, true);
    engine.update(0);
    expect(engine.key(" ")).toBe("ignore");
    expect(engine.errors).toBe(0);
  });

  it("counts untyped letters of a passed line as missed", () => {
    const engine = new KaraokeEngine(
      parseLRC("[00:00.00]hello\n[00:02.00]world"),
      4,
      true,
    );
    engine.update(0);
    typeAll(engine, "hel");
    engine.update(2.1);
    expect(engine.missed).toBe(2);
    const result = engine.finish(3);
    expect(result.missed).toBe(2 + 5);
    expect(result.total).toBe(10);
  });

  it("records one sample per second and finishes with stats", () => {
    const engine = new KaraokeEngine(
      parseLRC("[00:00.00]aaaaaaaaaa"),
      10,
      true,
    );
    engine.update(0);
    typeAll(engine, "aaaaa");
    engine.sample(1);
    typeAll(engine, "aaaaa");
    engine.sample(2);
    expect(engine.samples).toHaveLength(2);
    expect(engine.samples[0]).toMatchObject({ t: 1, raw: 60, err: 0 });
    const result = engine.finish(2);
    expect(result.correct).toBe(10);
    expect(result.acc).toBe(100);
    expect(result.wpm).toBe(60);
    expect(result.consistency).toBe(100);
  });
});
