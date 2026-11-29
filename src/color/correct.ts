/**
 * Пипетка: подгоняет фото так, чтобы средний цвет кружка стал измеренным.
 *
 * Поправка — множитель на каждый канал в линейном свете. Это правка
 * фотографии, а не измерение: точно совпадает только кружок.
 */
import type { Lab } from "../model/types.js";
import { labToLinearRgb, rgbToLab } from "./lab.js";
import { deltaE2000 } from "./deltaE.js";

export type Triple = [number, number, number];

export interface Circle {
  x: number;
  y: number;
  radius: number;
}

export interface Correction {
  gains: Triple;
  /** Средний цвет кружка до и после, sRGB 0..255. */
  before: Triple;
  after: Triple;
  /** Насколько результат в кружке отличается от замера (CIEDE2000). */
  deltaE: number;
  /** Замер не помещается в sRGB — точного совпадения быть не может. */
  outOfGamut: boolean;
  /** Правка сильная: остальная часть фото может выглядеть неестественно. */
  strong: boolean;
  /** Кружок почти пересвечен или почти чёрный. */
  exposure: "ok" | "bright" | "dark";
}

const decode = (v: number): number => {
  const c = v / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

const encode = (v: number): number => {
  const c = Math.max(0, Math.min(1, v));
  return 255 * (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
};

const DECODE = Array.from({ length: 256 }, (_, i) => decode(i));

/** Пиксели кружка без 5% самых тёмных и самых светлых (пылинки, блики). */
function samplePixels(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  { x, y, radius }: Circle,
): Triple[] {
  const pixels: Array<{ rgb: Triple; light: number }> = [];
  const r = Math.max(1, radius);
  for (let py = Math.max(0, Math.floor(y - r)); py <= Math.min(height - 1, Math.ceil(y + r)); py += 1) {
    for (let px = Math.max(0, Math.floor(x - r)); px <= Math.min(width - 1, Math.ceil(x + r)); px += 1) {
      if ((px - x) ** 2 + (py - y) ** 2 > r * r) continue;
      const i = (py * width + px) * 4;
      const rgb: Triple = [data[i]!, data[i + 1]!, data[i + 2]!];
      pixels.push({ rgb, light: 0.2126 * DECODE[rgb[0]]! + 0.7152 * DECODE[rgb[1]]! + 0.0722 * DECODE[rgb[2]]! });
    }
  }
  pixels.sort((p, q) => p.light - q.light);
  const cut = Math.floor(pixels.length * 0.05);
  return pixels.slice(cut, pixels.length - cut).map((p) => p.rgb);
}

/** Средний цвет в линейном свете после умножения на gains (с обрезкой). */
function meanLinear(pixels: Triple[], gains: Triple): Triple {
  const sum: Triple = [0, 0, 0];
  for (const p of pixels) {
    for (let c = 0; c < 3; c += 1) sum[c]! += Math.min(1, DECODE[p[c]!]! * gains[c]!);
  }
  return sum.map((v) => v / pixels.length) as Triple;
}

export function solveCorrection(
  data: Uint8ClampedArray | Uint8Array,
  width: number,
  height: number,
  circle: Circle,
  target: Lab,
): Correction {
  const pixels = samplePixels(data, width, height, circle);
  if (!pixels.length) throw new Error("Кружок не попал на фото");

  const lin = labToLinearRgb(target);
  const raw: Triple = [lin.r, lin.g, lin.b];
  const goal = raw.map((v) => Math.max(0, Math.min(1, v))) as Triple;
  const outOfGamut = raw.some((v) => v < -0.002 || v > 1.002);

  const start = meanLinear(pixels, [1, 1, 1]);
  const gains: Triple = [1, 1, 1];
  // Обрезка ярких пикселей сдвигает среднее, поэтому уточняем множители.
  for (let step = 0; step < 40; step += 1) {
    const mean = meanLinear(pixels, gains);
    for (let c = 0; c < 3; c += 1) {
      gains[c] = Math.min(1000, gains[c]! * (goal[c]! / Math.max(mean[c]!, 1e-5)));
    }
  }

  const end = meanLinear(pixels, gains);
  const to255 = (t: Triple): Triple => t.map((v) => Math.round(encode(v))) as Triple;
  const after = to255(end);
  const before = to255(start);
  const light = 0.2126 * start[0] + 0.7152 * start[1] + 0.0722 * start[2];

  return {
    gains,
    before,
    after,
    deltaE: deltaE2000(rgbToLab({ r: encode(end[0]), g: encode(end[1]), b: encode(end[2]) }), target),
    outOfGamut,
    strong: gains.some((g) => g < 0.55 || g > 1.8),
    exposure: light > 0.85 ? "bright" : light < 0.01 ? "dark" : "ok",
  };
}

/** Применяет поправку ко всему изображению (RGBA), меняя массив на месте. */
export function applyGains(data: Uint8ClampedArray, gains: Triple): void {
  const lut = gains.map((g) => Uint8ClampedArray.from(DECODE, (v) => Math.round(encode(v * g))));
  for (let i = 0; i < data.length; i += 4) {
    data[i] = lut[0]![data[i]!]!;
    data[i + 1] = lut[1]![data[i + 1]!]!;
    data[i + 2] = lut[2]![data[i + 2]!]!;
  }
}
