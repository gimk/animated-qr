import { afterEach, describe, expect, it, vi } from "vitest";
import { animateQr, build, getStats, ModuleClass } from "../src/index.ts";

function fakeCanvas(): HTMLCanvasElement {
  const ctx = {
    fillRect: () => {},
    clearRect: () => {},
    fillStyle: "#000",
  };
  return {
    width: 0,
    height: 0,
    style: {},
    getContext: () => ctx,
  } as unknown as HTMLCanvasElement;
}

afterEach(() => {
  vi.restoreAllMocks();
});

describe("getStats", () => {
  it("reports the animatable share of a layout", () => {
    const L = build({ text: "https://example.com", minVersion: 5 });
    const s = getStats(L);
    expect(s.version).toBe(5);
    expect(s.size).toBe(37);
    expect(s.ecl).toBe("M");
    expect(s.modules).toBe(1369);
    expect(s.animatedModules).toBe(527);
    expect(s.animatedShare).toBeCloseTo(0.385, 3);
    expect(s.usedBytes + s.freeBytes).toBe(L.cap);
  });

  it("counts the filler and remainder modules of L.cls", () => {
    const L = build({ text: "https://example.com", minVersion: 5 });
    let expected = 0;
    for (let i = 0; i < L.cls.length; i++) {
      if (L.cls[i] === ModuleClass.Filler || L.cls[i] === ModuleClass.Remainder) expected++;
    }
    expect(getStats(L).animatedModules).toBe(expected);
    expect(getStats(L).animatedModules).toBe(L.counts[2] + L.counts[4]);
  });
});

describe("low-filler warning", () => {
  const longText = "a".repeat(30);

  it("warns once when less than 10% of the code can animate", () => {
    const L = build({ text: longText, ecl: "H", version: "auto", minVersion: 1 });
    expect(getStats(L).animatedShare).toBeLessThan(0.1);

    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = animateQr(fakeCanvas(), {
      text: longText,
      ecl: "H",
      minVersion: 1,
      reducedMotion: "ignore",
    });
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn.mock.calls[0][0]).toMatch(/^\[animated-qr\] Only /);
    controller.stop();
  });

  it("does not warn again after a rebuild from the same controller", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = animateQr(fakeCanvas(), {
      text: longText,
      ecl: "H",
      minVersion: 1,
      reducedMotion: "ignore",
    });
    expect(warn).toHaveBeenCalledTimes(1);

    controller.setText("b".repeat(30));
    expect(getStats(controller.layout).animatedShare).toBeLessThan(0.1);
    expect(warn).toHaveBeenCalledTimes(1);
    controller.stop();
  });

  it("does not warn when warnings is false", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = animateQr(fakeCanvas(), {
      text: longText,
      ecl: "H",
      minVersion: 1,
      warnings: false,
      reducedMotion: "ignore",
    });
    expect(getStats(controller.layout).animatedShare).toBeLessThan(0.1);
    expect(warn).not.toHaveBeenCalled();
    controller.stop();
  });

  it("does not warn when the pattern is off", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = animateQr(fakeCanvas(), {
      text: longText,
      ecl: "H",
      minVersion: 1,
      pattern: "off",
      reducedMotion: "ignore",
    });
    expect(getStats(controller.layout).animatedShare).toBeLessThan(0.1);
    expect(warn).not.toHaveBeenCalled();
    controller.stop();
  });

  it("does not warn when enough of the code can animate", () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const controller = animateQr(fakeCanvas(), {
      text: "https://example.com",
      reducedMotion: "ignore",
    });
    expect(getStats(controller.layout).animatedShare).toBeGreaterThanOrEqual(0.1);
    expect(warn).not.toHaveBeenCalled();
    controller.stop();
  });
});
