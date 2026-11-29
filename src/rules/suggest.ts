/**
 * Замены для цвета, который спорит или сливается: близкие варианты,
 * которые по тем же правилам убирают конфликт.
 */
import type { Lab } from "../model/types.js";
import { deltaE2000 } from "../color/deltaE.js";
import { inGamut, labToLch, lchToLab } from "../color/lab.js";
import { tryOn, type RoomColor } from "./pair.js";

export interface Suggestion {
  lab: Lab;
  /** Чем отличается от исходного: «темнее, приглушённее». */
  change: string;
  deltaE: number;
  /** Сколько конфликтов остаётся (0 — все убраны). */
  problems: number;
}

export function countProblems(lab: Lab, others: RoomColor[]): number {
  return tryOn(lab, others)?.pairs.filter((p) => p.kind === "clash" || p.kind === "merge").length ?? 0;
}

/** Названия направлений тона в Lab (угол h). */
const HUES: Array<[number, string]> = [
  [0, "малиновому"], [35, "красному"], [60, "оранжевому"], [90, "жёлтому"],
  [135, "зелёному"], [190, "бирюзовому"], [260, "синему"], [310, "фиолетовому"], [360, "малиновому"],
];

function hueName(h: number): string {
  return HUES.reduce((best, item) => (Math.abs(item[0] - h) < Math.abs(best[0] - h) ? item : best))[1];
}

type Axis = "light" | "chroma" | "hue";

const L_STEPS = [-36, -30, -24, -18, -14, -10, -7, 0, 7, 10, 14, 18, 24, 30, 36];
const C_STEPS = [0.15, 0.25, 0.35, 0.45, 0.55, 0.7, 0.85, 1, 1.2, 1.4, 1.7];
const H_STEPS = [-90, -75, -60, -45, -35, -25, -15, 0, 15, 25, 35, 45, 60, 75, 90];

export interface Variant {
  lab: Lab;
  change: string;
  deltaE: number;
  axes: Axis[];
}

/** Близкие варианты цвета: меняем не больше двух свойств сразу, иначе это уже другой цвет. */
export function variants(next: Lab, hueSteps: number[] = H_STEPS): Variant[] {
  const base = labToLch(next);
  const list: Variant[] = [];
  for (const dL of L_STEPS) {
    for (const k of C_STEPS) {
      for (const dh of hueSteps) {
        const axes: Axis[] = [];
        if (dL) axes.push("light");
        if (k !== 1) axes.push("chroma");
        if (dh) axes.push("hue");
        if (!axes.length || axes.length > 2) continue;
        const L = base.L + dL;
        if (L < 5 || L > 97) continue;
        const h = (base.h + dh + 360) % 360;
        const exact = lchToLab({ L, C: base.C * k, h });
        // Округляем сразу: эти же числа потом показываем и примеряем.
        const round = (v: number): number => Math.round(v * 10) / 10;
        const lab = { L: round(exact.L), a: round(exact.a), b: round(exact.b) };
        if (!inGamut(lab)) continue;
        const deltaE = deltaE2000(next, lab);
        if (deltaE < 3) continue;
        const words = [
          dL ? (dL < 0 ? "темнее" : "светлее") : "",
          k !== 1 ? (k < 1 ? "приглушённее" : "насыщеннее") : "",
          dh ? `оттенок ближе к ${hueName(h)}` : "",
        ].filter(Boolean);
        list.push({ lab, change: words.join(", "), deltaE, axes });
      }
    }
  }
  return list;
}

export function suggestColors(next: Lab, others: RoomColor[], limit = 3): Suggestion[] {
  const current = countProblems(next, others);
  if (!current) return [];

  const found = variants(next).flatMap((v) => {
    const problems = countProblems(v.lab, others);
    return problems < current ? [{ ...v, problems }] : [];
  });
  found.sort((a, b) => a.problems - b.problems || a.deltaE - b.deltaE);
  if (!found.length) return [];

  const best = found[0]!.problems;
  const picked: typeof found = [];
  const different = (s: Suggestion): boolean => picked.every((p) => deltaE2000(p.lab, s.lab) >= 8);
  // Сначала по одному варианту на каждый вид изменения, потом ближайшие из остальных.
  for (const axis of ["light", "chroma", "hue"] as Axis[]) {
    const one = found.find((s) => s.problems === best && s.axes.length === 1 && s.axes[0] === axis && different(s));
    if (one && picked.length < limit) picked.push(one);
  }
  for (const s of found) {
    if (picked.length >= limit) break;
    if (s.problems === best && different(s)) picked.push(s);
  }
  return picked
    .sort((a, b) => a.deltaE - b.deltaE)
    .map(({ lab, change, deltaE, problems }) => ({ lab, change, deltaE, problems }));
}
