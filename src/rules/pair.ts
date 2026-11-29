/**
 * «Примерить»: как новый цвет выглядит рядом с каждым цветом комнаты.
 * Простые правила по светлоте, оттенку и насыщенности, без баллов.
 * Фактуру, рисунок и освещение они не учитывают.
 */
import type { Lab, Role } from "../model/types.js";
import { deltaE2000 } from "../color/deltaE.js";
import { chroma, labToLch } from "../color/lab.js";

export type PairKind = "clash" | "merge" | "accent" | "tone" | "calm";

export interface PairVerdict {
  kind: PairKind;
  reason: string;
}

/** Пороги в единицах Lab; хроматичность C* и угол тона в градусах. */
export const PAIR_LIMITS = {
  /** ΔE2000 меньше — почти один и тот же цвет. */
  sameDeltaE: 6,
  /** Разница L* меньше — спокойные цвета сливаются. */
  sameLightness: 6,
  /** C* от этого значения — цвет яркий. */
  bright: 20,
  /** C* меньше — почти серый, оттенок не считаем. */
  gray: 6,
  /** Разброс тона, при котором два ярких цвета спорят. */
  farHue: 60,
  /** Разброс тона, при котором оттенки близкие. */
  nearHue: 40,
};

export const PAIR_LABEL: Record<PairKind, string> = {
  clash: "Может спорить",
  merge: "Сливается",
  accent: "Заметный акцент",
  tone: "В тон",
  calm: "Спокойно",
};

/** Порядок показа: сначала то, на что стоит посмотреть. */
const ORDER: PairKind[] = ["clash", "merge", "accent", "tone", "calm"];

export function judgePair(next: Lab, other: Lab): PairVerdict {
  const t = PAIR_LIMITS;
  const c1 = chroma(next);
  const c2 = chroma(other);
  const dL = next.L - other.L;
  const rawHue = Math.abs(labToLch(next).h - labToLch(other).h);
  const dHue = Math.min(rawHue, 360 - rawHue);
  const bothHued = c1 >= t.gray && c2 >= t.gray;

  if (deltaE2000(next, other) < t.sameDeltaE) return { kind: "merge", reason: "цвета почти не отличаются" };
  if (c1 >= t.bright && c2 >= t.bright && dHue > t.farHue) {
    return { kind: "clash", reason: "оба яркие, а оттенки далеки" };
  }
  if (Math.abs(dL) < t.sameLightness && c1 < t.bright && c2 < t.bright) {
    return { kind: "merge", reason: "почти одинаково светлые" };
  }
  // Приглушённые тёплый и холодный рядом: спорят подтоны.
  const undertones = (next.b > 5 && other.b < -5) || (next.b < -5 && other.b > 5);
  if (undertones && c1 < t.bright && c2 < t.bright && Math.abs(dL) < 20) {
    return { kind: "clash", reason: "тёплый и холодный подтон при близкой светлоте" };
  }
  if (bothHued && dHue < t.nearHue && Math.abs(dL) <= 45) return { kind: "tone", reason: "близкие оттенки" };
  if (c1 >= t.bright && c1 - c2 >= 15) return { kind: "accent", reason: "яркий на фоне спокойного" };
  if (c2 >= t.bright && c2 - c1 >= 15) return { kind: "calm", reason: "не спорит с ярким соседом" };
  if (Math.abs(dL) > 45) return { kind: "accent", reason: "резкая разница по светлоте" };
  if (bothHued && dHue < t.nearHue) return { kind: "tone", reason: "близкие оттенки" };
  if (c1 < t.gray || c2 < t.gray) return { kind: "calm", reason: "почти нейтральный рядом не спорит" };
  return {
    kind: "calm",
    reason: Math.abs(dL) >= 20 ? "хорошая разница по светлоте" : "приглушённые цвета уживаются",
  };
}

export interface RoomColor {
  id: string;
  role: Role;
  lab: Lab;
}

export interface TryOnResult {
  /** Главный вывод. */
  kind: PairKind;
  pairs: Array<PairVerdict & { id: string; role: Role }>;
}

/** Сравнивает новый цвет со всем, что останется в комнате. */
export function tryOn(next: Lab, others: RoomColor[]): TryOnResult | null {
  if (!others.length) return null;
  const pairs = others
    .map((o) => ({ id: o.id, role: o.role, ...judgePair(next, o.lab) }))
    .sort((a, b) => ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind));
  // Если ничего не бросается в глаза, говорим «в тон», когда родных оттенков не меньше половины.
  let kind = pairs[0]!.kind;
  if (kind === "tone" || kind === "calm") {
    kind = pairs.filter((p) => p.kind === "tone").length * 2 >= pairs.length ? "tone" : "calm";
  }
  return { kind, pairs };
}
