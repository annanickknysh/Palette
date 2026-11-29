/**
 * Почему проверка комнаты не «норма» и что можно заменить, чтобы она стала нормой.
 */
import type { Lab, Role } from "../model/types.js";
import { deltaE2000 } from "../color/deltaE.js";
import { chroma, isCool, isWarm, labToLch, lrvFromLab } from "../color/lab.js";
import {
  DEFAULT_THRESHOLDS as T,
  checkCompatibility,
  type CompatibilityCheck,
  type Level,
  type RuleColor,
} from "./compat.js";
import { variants, type Variant } from "./suggest.js";

export type CheckId = CompatibilityCheck["id"];

export interface Explanation {
  why: string;
  /** Что сделать без подбора цвета. */
  advice: string;
  /** Номера цветов (в переданном списке), из-за которых проверка сработала. */
  culprits: number[];
}

export interface Fix {
  /** Номер цвета, который предлагаем заменить. */
  index: number;
  lab: Lab;
  change: string;
  deltaE: number;
  /** true — проверка станет «норма», false — только первый шаг. */
  full: boolean;
}

function hueGap(a: Lab, b: Lab): number {
  const raw = Math.abs(labToLch(a).h - labToLch(b).h);
  return Math.min(raw, 360 - raw);
}

/** Пара с самой большой разницей тона среди цветных. */
function farthest(colors: RuleColor[]): { pair: [number, number]; gap: number } | null {
  let result: { pair: [number, number]; gap: number } | null = null;
  colors.forEach((x, i) => {
    colors.forEach((y, j) => {
      if (j <= i || chroma(x.lab) < 10 || chroma(y.lab) < 10) return;
      const gap = hueGap(x.lab, y.lab);
      if (!result || gap > result.gap) result = { pair: [i, j], gap };
    });
  });
  return result;
}

function lightnessPair(colors: RuleColor[]): [number, number] | null {
  const walls = colors.findIndex((c) => c.role === "walls");
  const floor = colors.findIndex((c) => c.role === "floor");
  if (walls >= 0 && floor >= 0) return [walls, floor];
  if (colors.length < 2) return null;
  const values = colors.map((c) => lrvFromLab(c.lab));
  return [values.indexOf(Math.max(...values)), values.indexOf(Math.min(...values))];
}

export function explainCheck(id: CheckId, colors: RuleColor[]): Explanation | null {
  const name = (i: number): string => `«${colors[i]!.label}»`;
  if (id === "hue") {
    const far = farthest(colors);
    if (!far) return null;
    const culprits = colors.flatMap((x, i) =>
      chroma(x.lab) >= 10 &&
      colors.some((y) => chroma(y.lab) >= 10 && hueGap(x.lab, y.lab) >= T.hue.contrastBelow)
        ? [i]
        : [],
    );
    return {
      why: `${name(far.pair[0])} и ${name(far.pair[1])} стоят почти напротив на цветовом круге: ${Math.round(far.gap)}° при границе ${T.hue.contrastBelow}°. Такие цвета усиливают друг друга.`,
      advice: "Это не ошибка: если контраст нравится, оставьте. Спокойнее будет, если один из цветов приглушить или увести ближе к другому.",
      culprits,
    };
  }
  if (id === "chroma") {
    const culprits = colors.flatMap((c, i) => (chroma(c.lab) > T.chroma.accentAbove ? [i] : []));
    return {
      why: `Ярких цветов ${culprits.length}, и они соперничают за внимание.`,
      advice: "Оставьте ярким что-то одно, остальные приглушите. Дерево тоже часто считается ярким: тогда смотрите на глаз.",
      culprits,
    };
  }
  if (id === "lightness") {
    const pair = lightnessPair(colors);
    if (!pair) return null;
    const diff = Math.round(Math.abs(lrvFromLab(colors[pair[0]]!.lab) - lrvFromLab(colors[pair[1]]!.lab)));
    const sharp = diff > T.lightness.workingBelow;
    return {
      why: `${name(pair[0])} и ${name(pair[1])}: разница светлоты ${diff}. Хорошо читается разница от ${T.lightness.softBelow} до ${T.lightness.workingBelow}.`,
      advice: sharp
        ? "Контраст резкий. Если так и задумано, оставьте; мягче будет, если тёмное осветлить или светлое притемнить."
        : "Цвета близки по светлоте. Сделайте один заметно темнее или светлее.",
      culprits: [...pair],
    };
  }
  if (id === "temperature") {
    const culprits = colors.flatMap((c, i) => (Math.abs(c.lab.b) >= T.temperature.neutralBand ? [i] : []));
    const warm = culprits.some((i) => isWarm(colors[i]!.lab));
    const cool = culprits.some((i) => isCool(colors[i]!.lab));
    if (warm && cool) return null;
    return {
      why: `Все заметные по температуре цвета ${warm ? "тёплые" : "холодные"}.`,
      advice: `Это не ошибка. Чтобы гамма не выглядела однообразной, добавьте один ${warm ? "холодный (серо-голубой, зелёно-голубой)" : "тёплый (песочный, терракотовый)"} предмет: подушку, плед или вазу.`,
      culprits,
    };
  }
  return null;
}

const RANK: Record<Level, number> = { ok: 0, warn: 1, risk: 2 };

/** Чем меньше число, тем проще заменить вещь на самом деле. */
const EFFORT: Record<Role, number> = {
  pillow: 0, vase: 0, throw: 1, accent: 1, picture: 1, lamp: 2, textile: 3, rug: 3,
  shelf: 4, walls: 5, furniture: 6, wardrobe: 7, floor: 8, ceiling: 9,
};

/** Насколько далеко проверка от нормы: для «первого шага», когда одной заменой не исправить. */
function distance(id: CheckId, colors: RuleColor[]): number {
  if (id === "chroma") return colors.filter((c) => chroma(c.lab) > T.chroma.accentAbove).length;
  if (id === "hue") {
    return (explainCheck("hue", colors)?.culprits.length ?? 0) * 1000 + (farthest(colors)?.gap ?? 0);
  }
  return 0;
}

const WIDE_HUES = [-180, -150, -120, -90, -60, -45, -25, 0, 25, 45, 60, 90, 120, 150];

export function fixCheck(id: CheckId, colors: RuleColor[], limit = 3): Fix[] {
  const levels = (list: RuleColor[]): Map<CheckId, Level> =>
    new Map(checkCompatibility(list).map((c) => [c.id, c.level]));
  const before = levels(colors);
  if ((before.get(id) ?? "ok") === "ok") return [];
  const explanation = explainCheck(id, colors);
  if (!explanation) return [];

  const order = [...explanation.culprits].sort((a, b) => EFFORT[colors[a]!.role] - EFFORT[colors[b]!.role]);
  const start = distance(id, colors);

  const perItem = order.map((index) => {
    const list: Array<Fix & Variant> = [];
    const candidates = variants(colors[index]!.lab, id === "temperature" ? WIDE_HUES : undefined);
    for (const v of candidates.sort((a, b) => a.deltaE - b.deltaE)) {
      const changed = colors.map((c, i) => (i === index ? { ...c, lab: v.lab } : c));
      const after = levels(changed);
      // Остальные проверки не должны стать хуже.
      const worse = [...after].some(([key, level]) => key !== id && RANK[level] > RANK[before.get(key) ?? "ok"]);
      if (worse) continue;
      const full = (after.get(id) ?? "ok") === "ok";
      if (!full && distance(id, changed) >= start) continue;
      list.push({ ...v, index, full });
    }
    return list.sort((a, b) => Number(b.full) - Number(a.full) || a.deltaE - b.deltaE);
  });

  // Если есть варианты, полностью снимающие замечание, неполные не показываем.
  const anyFull = perItem.some((list) => list.some((f) => f.full));
  const usable = perItem.map((list) => (anyFull ? list.filter((f) => f.full) : list));

  const picked: Array<Fix & Variant> = [];
  // По кругу: сначала по одному варианту на разные предметы.
  for (let round = 0; round < limit && picked.length < limit; round += 1) {
    for (const list of usable) {
      if (picked.length >= limit) break;
      const next = list.find(
        (f) => !picked.some((p) => p.index === f.index && deltaE2000(p.lab, f.lab) < 8),
      );
      if (next) picked.push(next);
    }
  }
  return picked.map(({ index, lab, change, deltaE, full }) => ({ index, lab, change, deltaE, full }));
}
