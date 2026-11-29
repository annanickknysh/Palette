import test from "node:test";
import assert from "node:assert/strict";

import { deltaE2000, qualityOf } from "../src/color/deltaE.js";
import {
  hexToLab,
  inGamut,
  labToHex,
  labToLch,
  lchToLab,
  lrvFromLab,
  labToRgb,
  rgbToLab,
} from "../src/color/lab.js";

/** Эталонные пары из Sharma, Wu, Dalal (2005), CIEDE2000. */
const sharma: Array<[number, number, number, number, number, number, number]> = [
  [50, 2.6772, -79.7751, 50, 0, -82.7485, 2.0425],
  [50, 3.1571, -77.2803, 50, 0, -82.7485, 2.8615],
  [50, 2.8361, -74.02, 50, 0, -82.7485, 3.4412],
  [50, -1.3802, -84.2814, 50, 0, -82.7485, 1.0],
  [50, 2.5, 0, 50, 0, -2.5, 4.3065],
  [60.2574, -34.0099, 36.2677, 60.4626, -34.1751, 39.4387, 1.2644],
];

test("CIEDE2000 совпадает с эталонными парами", () => {
  for (const [L1, a1, b1, L2, a2, b2, expected] of sharma) {
    const got = deltaE2000({ L: L1, a: a1, b: b1 }, { L: L2, a: a2, b: b2 });
    assert.ok(
      Math.abs(got - expected) < 0.001,
      `ΔE ${got.toFixed(4)} вместо ${expected}`,
    );
  }
});

test("ΔE симметричен", () => {
  const p = { L: 40, a: 12, b: -8 };
  const q = { L: 62, a: -4, b: 15 };
  assert.ok(Math.abs(deltaE2000(p, q) - deltaE2000(q, p)) < 1e-9);
});

test("пороги качества различия", () => {
  assert.equal(qualityOf(0.4), "same");
  assert.equal(qualityOf(1.5), "imperceptible");
  assert.equal(qualityOf(3.2), "close");
  assert.equal(qualityOf(7), "same-family");
  assert.equal(qualityOf(20), "far");
});

test("Lab → HEX на известных цветах", () => {
  assert.equal(labToHex({ L: 100, a: 0, b: 0 }), "#FFFFFF");
  assert.equal(labToHex({ L: 53.24, a: 80.09, b: 67.2 }), "#FF0000");
  assert.equal(labToHex({ L: 0, a: 0, b: 0 }), "#000000");
});

test("HEX → Lab → HEX возвращается к исходному", () => {
  for (const hex of ["#E1D6C8", "#607667", "#3E4553", "#C8B9A6"]) {
    assert.equal(labToHex(hexToLab(hex)), hex);
  }
});

test("RGB → Lab → RGB устойчив", () => {
  const rgb = { r: 62, g: 69, b: 83 };
  const back = labToRgb(rgbToLab(rgb));
  assert.deepEqual(back, rgb);
});

test("проверка gamut", () => {
  assert.equal(inGamut({ L: 50, a: 0, b: 0 }), true);
  // Заведомо вне sRGB: экстремально насыщенный зелёный при высокой светлоте.
  assert.equal(inGamut({ L: 90, a: -120, b: 90 }), false);
});

test("LCh ↔ Lab", () => {
  const lab = { L: 62.3, a: 12.1, b: 18.4 };
  const back = lchToLab(labToLch(lab));
  assert.ok(Math.abs(back.L - lab.L) < 1e-9);
  assert.ok(Math.abs(back.a - lab.a) < 1e-9);
  assert.ok(Math.abs(back.b - lab.b) < 1e-9);
});

test("LRV: белый около 100, чёрный около 0", () => {
  assert.ok(lrvFromLab({ L: 100, a: 0, b: 0 }) > 99.5);
  assert.ok(lrvFromLab({ L: 0, a: 0, b: 0 }) < 0.5);
  const mid = lrvFromLab({ L: 50, a: 0, b: 0 });
  assert.ok(mid > 15 && mid < 25, `LRV серого 50: ${mid}`);
});
