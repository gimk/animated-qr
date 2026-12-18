import { describe, expect, it } from "vitest";
import jsQR from "jsqr";
import { animateQr, build, padFiller, toRgba, type Layout } from "../src/index.ts";

const TEXT = "x";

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

function staticModules(): Uint8Array {
  return padFiller(build({ text: TEXT, ecl: "M", version: "auto", minVersion: 5, mask: "auto" })).slice();
}

function decode(L: Layout, modules: Uint8Array): string | null {
  const { width, height, data } = toRgba(L, modules, { moduleSize: 4, quietZone: 4 });
  const result = jsQR(data, width, height, { inversionAttempts: "dontInvert" });
  return result ? new TextDecoder().decode(Uint8Array.from(result.binaryData)) : null;
}

describe("animateQr static patterns", () => {
  it("draws spec padding when pattern is null", () => {
    const frames: Uint8Array[] = [];
    const controller = animateQr(fakeCanvas(), {
      text: TEXT,
      pattern: null,
      reducedMotion: "ignore",
      onFrame: (modules) => frames.push(modules.slice()),
    });

    expect(frames).toHaveLength(1);
    expect(frames[0]).toEqual(staticModules());
    expect(controller.playing).toBe(false);
    controller.stop();
  });

  it("draws spec padding after setOptions sets pattern to null", () => {
    const frames: Uint8Array[] = [];
    const controller = animateQr(fakeCanvas(), {
      text: TEXT,
      pattern: "wave",
      reducedMotion: "ignore",
      onFrame: (modules) => frames.push(modules.slice()),
    });

    controller.setOptions({ pattern: null });

    expect(frames[frames.length - 1]).toEqual(staticModules());
    expect(controller.playing).toBe(false);
    controller.stop();
  });

  it("renders different wave frames that both decode", () => {
    const frames: Uint8Array[] = [];
    const controller = animateQr(fakeCanvas(), {
      text: TEXT,
      pattern: "wave",
      reducedMotion: "ignore",
      onFrame: (modules) => frames.push(modules.slice()),
    });

    controller.renderAt(0);
    const at0 = frames[frames.length - 1];
    controller.renderAt(1.3);
    const at13 = frames[frames.length - 1];

    expect(at13).not.toEqual(at0);
    expect(decode(controller.layout, at0)).toBe(TEXT);
    expect(decode(controller.layout, at13)).toBe(TEXT);
    controller.stop();
  });
});

describe("public pattern API", () => {
  it("does not export individual pattern factories", async () => {
    const keys = Object.keys(await import("../src/index.ts"));
    for (const name of ["wave", "blobs"]) {
      expect(keys).not.toContain(name);
    }
  });
});
