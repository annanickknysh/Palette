/**
 * Конверсии цвета: Lab (D65, 2°) ↔ XYZ ↔ sRGB ↔ HEX, LCh, LRV.
 *
 * Важно: приложение хранит Lab с прибора как есть. Здесь пересчёт идёт
 * для стандартного D65/2°; если прибор мерил при 10°, это фиксируется
 * в условиях измерения и показывается пользователю, но не «пересчитывается»
 * молча — честнее сказать, что наблюдатель другой.
 */
import type { Lab, Lch, Rgb } from "../model/types.js";

/** Стандартный наблюдатель 2°, D65. */
const WHITE = { X: 0.95047, Y: 1.0, Z: 1.08883 } as const;

const EPS = 216 / 24389;
const KAPPA = 24389 / 27;

export function labToXyz({ L, a, b }: Lab): { X: number; Y: number; Z: number } {
  const fy = (L + 16) / 116;
  const fx = fy + a / 500;
  const fz = fy - b / 200;

  const inv = (t: number): number => {
    const t3 = t ** 3;
    return t3 > EPS ? t3 : (116 * t - 16) / KAPPA;
  };

  return {
    X: WHITE.X * inv(fx),
    Y: WHITE.Y * inv(fy),
    Z: WHITE.Z * inv(fz),
  };
}

export function xyzToLab({ X, Y, Z }: { X: number; Y: number; Z: number }): Lab {
  const f = (t: number): number =>
    t > EPS ? Math.cbrt(t) : (KAPPA * t + 16) / 116;

  const fx = f(X / WHITE.X);
  const fy = f(Y / WHITE.Y);
  const fz = f(Z / WHITE.Z);

  return { L: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
}

const srgbEncode = (c: number): number =>
  c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055;

const srgbDecode = (c: number): number =>
  c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;

/** Линейные RGB до гамма-кодирования — нужны для проверки gamut и поправок. */
export function labToLinearRgb(lab: Lab): { r: number; g: number; b: number } {
  const { X, Y, Z } = labToXyz(lab);
  return {
    r: X * 3.2406 + Y * -1.5372 + Z * -0.4986,
    g: X * -0.9689 + Y * 1.8758 + Z * 0.0415,
    b: X * 0.0557 + Y * -0.204 + Z * 1.057,
  };
}

/** Lab → sRGB. Значения вне диапазона клипуются; проверяйте inGamut(). */
export function labToRgb(lab: Lab): Rgb {
  const lin = labToLinearRgb(lab);
  const to255 = (v: number): number =>
    Math.round(Math.max(0, Math.min(255, srgbEncode(v) * 255)));
  return { r: to255(lin.r), g: to255(lin.g), b: to255(lin.b) };
}

export function rgbToLab({ r, g, b }: Rgb): Lab {
  const R = srgbDecode(r / 255);
  const G = srgbDecode(g / 255);
  const B = srgbDecode(b / 255);
  return xyzToLab({
    X: R * 0.4124 + G * 0.3576 + B * 0.1805,
    Y: R * 0.2126 + G * 0.7152 + B * 0.0722,
    Z: R * 0.0193 + G * 0.1192 + B * 0.9505,
  });
}

/** Помещается ли цвет в экранный диапазон sRGB (допуск — на округление). */
export function inGamut(lab: Lab, tolerance = 0.002): boolean {
  const lin = labToLinearRgb(lab);
  return [lin.r, lin.g, lin.b].every((v) => v >= -tolerance && v <= 1 + tolerance);
}

export function rgbToHex({ r, g, b }: Rgb): string {
  const h = (v: number): string => Math.round(v).toString(16).padStart(2, "0");
  return `#${h(r)}${h(g)}${h(b)}`.toUpperCase();
}

export function hexToRgb(hex: string): Rgb {
  const clean = hex.replace(/^#/, "");
  const full =
    clean.length === 3
      ? clean.split("").map((c) => c + c).join("")
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Некорректный HEX: ${hex}`);
  }
  return {
    r: parseInt(full.slice(0, 2), 16),
    g: parseInt(full.slice(2, 4), 16),
    b: parseInt(full.slice(4, 6), 16),
  };
}

export function labToHex(lab: Lab): string {
  return rgbToHex(labToRgb(lab));
}

export function hexToLab(hex: string): Lab {
  return rgbToLab(hexToRgb(hex));
}

export function labToLch({ L, a, b }: Lab): Lch {
  const C = Math.hypot(a, b);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { L, C, h };
}

export function lchToLab({ L, C, h }: Lch): Lab {
  const rad = (h * Math.PI) / 180;
  return { L, a: C * Math.cos(rad), b: C * Math.sin(rad) };
}

/**
 * LRV (Light Reflectance Value) — коэффициент отражения света, 0..100.
 * Считаем как Y при D65/2°, умноженный на 100. У красок LRV обычно меряют
 * при освещении C — расхождение с D65 невелико, но в карточке это
 * подписывается как «расчётный».
 */
export function lrvFromLab(lab: Lab): number {
  const { Y } = labToXyz(lab);
  return Math.max(0, Math.min(100, Y * 100));
}

export function isWarm(lab: Lab): boolean {
  return lab.b > 5;
}

export function isCool(lab: Lab): boolean {
  return lab.b < -5;
}

export function chroma(lab: Lab): number {
  return Math.hypot(lab.a, lab.b);
}

export type Temperature = "warm" | "cool" | "neutral";

/** Группа для фильтра по оттенку: те же пороги, что в правилах сочетаемости. */
export function temperatureOf(lab: Lab): Temperature {
  return isWarm(lab) ? "warm" : isCool(lab) ? "cool" : "neutral";
}
