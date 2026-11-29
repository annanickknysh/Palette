/**
 * Подбор ближайших цветов из личного справочника.
 *
 * Принцип: «ближайший» ≠ «тот же самый». Всегда возвращаем ΔE и подпись
 * качества, а не только код.
 */
import type { Lab, PaletteColor, PaletteSystem } from "../model/types.js";
import { deltaE2000, qualityOf, qualityText, type DifferenceQuality } from "./deltaE.js";

export interface Match {
  color: PaletteColor;
  deltaE: number;
  quality: DifferenceQuality;
  qualityText: string;
}

export interface MatchOptions {
  system?: PaletteSystem;
  /** Отсечь всё, что дальше порога. */
  maxDeltaE?: number;
  limit?: number;
}

export function findNearest(
  target: Lab,
  palette: readonly PaletteColor[],
  options: MatchOptions = {},
): Match[] {
  const { system, maxDeltaE, limit = 1 } = options;

  const prepared = palette
    .filter((c) => (system ? c.system === system : true))
    .map<Match>((color) => {
      const d = deltaE2000(target, color.lab);
      return {
        color,
        deltaE: d,
        quality: qualityOf(d),
        qualityText: qualityText(d),
      };
    })
    .filter((m) => (maxDeltaE === undefined ? true : m.deltaE <= maxDeltaE))
    .sort((x, y) => x.deltaE - y.deltaE);

  return prepared.slice(0, limit);
}

/** Ранжирование всех карточек по близости — для «похоже на подушку №12». */
export function rankCards<T extends { id: string; lab: Lab }>(
  target: Lab,
  cards: readonly T[],
  limit = 3,
  maxDeltaE = 12,
): Array<T & { deltaE: number }> {
  return cards
    .map((card) => ({ ...card, deltaE: deltaE2000(target, card.lab) }))
    .filter((c) => c.deltaE <= maxDeltaE)
    .sort((a, b) => a.deltaE - b.deltaE)
    .slice(0, limit);
}
