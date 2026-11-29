/**
 * Правила сочетаемости: простые, объяснимые, с числами.
 *
 * Никаких «оценок 7 из 10». Каждая проверка возвращает одно из трёх
 * состояний и одну фразу, которую можно показать пользователю.
 * Пороги вынесены в DEFAULT_THRESHOLDS — их можно менять без правки логики.
 */
import type { Lab, Role } from "../model/types.js";
import { chroma, isCool, isWarm, labToLch, lrvFromLab } from "../color/lab.js";

export interface Thresholds {
  lightness: {
    mergeBelow: number; // меньше — сливаются
    softBelow: number; // мягкий контраст
    workingBelow: number; // рабочий контраст
    // выше workingBelow — резкий
  };
  temperature: {
    neutralBand: number; // |b*| меньше — нейтральный
  };
  hue: {
    relatedBelow: number; // родственные
    neighbourBelow: number; // соседние
    contrastBelow: number; // контрастные
    // выше — комплементарные
  };
  chroma: {
    accentAbove: number; // C* больше — акцент
  };
}

export const DEFAULT_THRESHOLDS: Thresholds = {
  lightness: { mergeBelow: 8, softBelow: 20, workingBelow: 45 },
  temperature: { neutralBand: 5 },
  hue: { relatedBelow: 30, neighbourBelow: 60, contrastBelow: 120 },
  chroma: { accentAbove: 25 },
};

export type Level = "ok" | "warn" | "risk";

export interface CompatibilityCheck {
  id: "lightness" | "temperature" | "hue" | "chroma" | "shares";
  level: Level;
  title: string;
  text: string;
}

export interface RuleColor {
  role: Role;
  lab: Lab;
  label: string;
}

const roleName: Record<Role, string> = {
  walls: "стены",
  floor: "пол",
  ceiling: "потолок",
  furniture: "мебель",
  textile: "шторы",
  accent: "акцент",
  pillow: "подушка",
  throw: "плед",
  rug: "ковёр",
  picture: "картина",
  wardrobe: "шкаф",
  lamp: "торшер",
  shelf: "полка",
  vase: "ваза",
};

function checkLightness(
  colors: RuleColor[],
  t: Thresholds,
): CompatibilityCheck | null {
  const walls = colors.find((c) => c.role === "walls");
  const floor = colors.find((c) => c.role === "floor");
  const pair = walls && floor ? [walls, floor] : null;

  if (!pair) {
    const values = colors.map((c) => lrvFromLab(c.lab));
    if (values.length < 2) return null;
    const diff = Math.max(...values) - Math.min(...values);
    return lightnessVerdict(diff, "самый светлый и самый тёмный элемент", t);
  }

  const [w, f] = pair as [RuleColor, RuleColor];
  const diff = Math.abs(lrvFromLab(w.lab) - lrvFromLab(f.lab));
  return lightnessVerdict(
    diff,
    `${roleName[w.role]} LRV ${Math.round(lrvFromLab(w.lab))}, ${roleName[f.role]} ${Math.round(lrvFromLab(f.lab))}`,
    t,
  );
}

function lightnessVerdict(
  diff: number,
  context: string,
  t: Thresholds,
): CompatibilityCheck {
  if (diff < t.lightness.mergeBelow) {
    return {
      id: "lightness",
      level: "risk",
      title: "Светлота",
      text: `${context}: разница ${Math.round(diff)} — цвета сливаются.`,
    };
  }
  if (diff < t.lightness.softBelow) {
    return {
      id: "lightness",
      level: "warn",
      title: "Светлота",
      text: `${context}: разница ${Math.round(diff)} — мягкий контраст.`,
    };
  }
  if (diff <= t.lightness.workingBelow) {
    return {
      id: "lightness",
      level: "ok",
      title: "Светлота",
      text: `${context}: разница ${Math.round(diff)} — рабочий контраст.`,
    };
  }
  return {
    id: "lightness",
    level: "warn",
    title: "Светлота",
    text: `${context}: разница ${Math.round(diff)} — резкий контраст, для акцента годится.`,
  };
}

function checkTemperature(
  colors: RuleColor[],
  t: Thresholds,
): CompatibilityCheck | null {
  const chromatic = colors.filter(
    (c) => Math.abs(c.lab.b) >= t.temperature.neutralBand,
  );
  const warm = chromatic.filter((c) => isWarm(c.lab));
  const cool = chromatic.filter((c) => isCool(c.lab));

  if (warm.length === 0 && cool.length === 0) {
    return {
      id: "temperature",
      level: "ok",
      title: "Температура",
      text: "Все цвета нейтральные — спокойная основа.",
    };
  }
  if (warm.length > 0 && cool.length > 0) {
    return {
      id: "temperature",
      level: "ok",
      title: "Температура",
      text: `Тёплые и холодные рядом: ${warm.length} тёплых, ${cool.length} холодных — это противовес.`,
    };
  }
  const side = warm.length > 0 ? "тёплая" : "холодная";
  return {
    id: "temperature",
    level: chromatic.length >= 3 ? "warn" : "ok",
    title: "Температура",
    text: `Гамма только ${side} — можно добавить один элемент с противовесом.`,
  };
}

function checkHue(
  colors: RuleColor[],
  t: Thresholds,
): CompatibilityCheck | null {
  const chromatic = colors.filter((c) => chroma(c.lab) >= 10);
  if (chromatic.length < 2) return null;

  let maxDiff = 0;
  for (let i = 0; i < chromatic.length; i += 1) {
    for (let j = i + 1; j < chromatic.length; j += 1) {
      const h1 = labToLch(chromatic[i]!.lab).h;
      const h2 = labToLch(chromatic[j]!.lab).h;
      const raw = Math.abs(h1 - h2);
      maxDiff = Math.max(maxDiff, Math.min(raw, 360 - raw));
    }
  }

  if (maxDiff < t.hue.relatedBelow) {
    return {
      id: "hue",
      level: "ok",
      title: "Оттенки",
      text: `Разброс тона ${Math.round(maxDiff)}° — родственные оттенки.`,
    };
  }
  if (maxDiff < t.hue.neighbourBelow) {
    return {
      id: "hue",
      level: "ok",
      title: "Оттенки",
      text: `Разброс тона ${Math.round(maxDiff)}° — соседние оттенки.`,
    };
  }
  if (maxDiff < t.hue.contrastBelow) {
    return {
      id: "hue",
      level: "ok",
      title: "Оттенки",
      text: `Разброс тона ${Math.round(maxDiff)}° — контрастные оттенки.`,
    };
  }
  return {
    id: "hue",
    level: "warn",
    title: "Оттенки",
    text: `Разброс тона ${Math.round(maxDiff)}° — комплементарные, сильный контраст.`,
  };
}

function checkChroma(
  colors: RuleColor[],
  t: Thresholds,
): CompatibilityCheck | null {
  const accents = colors.filter((c) => chroma(c.lab) > t.chroma.accentAbove);
  if (accents.length === 0) {
    return {
      id: "chroma",
      level: "ok",
      title: "Насыщенность",
      text: "Насыщенных акцентов нет — спокойная гамма.",
    };
  }
  if (accents.length === 1) {
    return {
      id: "chroma",
      level: "ok",
      title: "Насыщенность",
      text: `Один акцент: ${accents[0]!.label}.`,
    };
  }
  return {
    id: "chroma",
    level: "warn",
    title: "Насыщенность",
    text: `Насыщенных элементов ${accents.length} — они спорят друг с другом.`,
  };
}

/** Нормирует доли к 100% и подсказывает, если сумма была далека от 100. */
export function normalizeShares(
  shares: number[],
): { values: number[]; adjusted: boolean } {
  const positive = shares.map((s) => Math.max(0, s));
  const sum = positive.reduce((acc, v) => acc + v, 0);
  if (sum === 0) {
    const even = 100 / Math.max(1, shares.length);
    return { values: shares.map(() => even), adjusted: true };
  }
  const values = positive.map((v) => (v / sum) * 100);
  return { values, adjusted: Math.abs(sum - 100) > 0.5 };
}

function checkShares(shares: number[]): CompatibilityCheck | null {
  if (shares.length === 0) return null;
  const sum = shares.reduce((acc, v) => acc + v, 0);
  if (Math.abs(sum - 100) <= 0.5) {
    return {
      id: "shares",
      level: "ok",
      title: "Доли",
      text: "Сумма долей 100%.",
    };
  }
  return {
    id: "shares",
    level: "warn",
    title: "Доли",
    text: `Сумма долей ${Math.round(sum)}% — приложение нормирует до 100%.`,
  };
}

export function checkCompatibility(
  colors: RuleColor[],
  shares: number[] = [],
  thresholds: Thresholds = DEFAULT_THRESHOLDS,
): CompatibilityCheck[] {
  return [
    checkLightness(colors, thresholds),
    checkTemperature(colors, thresholds),
    checkHue(colors, thresholds),
    checkChroma(colors, thresholds),
    checkShares(shares),
  ].filter((c): c is CompatibilityCheck => c !== null);
}
