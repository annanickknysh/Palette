/**
 * Выгрузка приложения колориметра: "name","L","a","b","360nm",…,"780nm".
 * Спектр сохраняем как есть; нули по краям — прибор там не измеряет.
 * Комнаты, материала, даты и условий замера в файле нет.
 */
import type { ItemType, Lab, Material } from "../model/types.js";
import { splitCsvLine } from "./csv.js";

export interface Spectrum {
  /** Длина волны первого значения, нм, и шаг. */
  start: number;
  step: number;
  /** Коэффициент отражения, %. */
  values: number[];
}

export interface DeviceRow {
  line: number;
  name: string;
  lab: Lab;
  spectrum?: Spectrum;
}

export interface DeviceReport {
  rows: DeviceRow[];
  errors: Array<{ line: number; reason: string }>;
}

const number = (raw: string | undefined): number => {
  const text = (raw ?? "").replace("−", "-").replace(",", ".").trim();
  return text === "" ? NaN : Number(text);
};

export function parseDeviceCsv(text: string): DeviceReport {
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const headerAt = lines.findIndex((l) => l.trim());
  const header = lines[headerAt] ?? "";
  const delimiter = header.includes(";") ? ";" : header.includes("\t") ? "\t" : ",";
  const names = splitCsvLine(header, delimiter).map((n) => n.toLowerCase());
  const column = { name: names.indexOf("name"), L: names.indexOf("l"), a: names.indexOf("a"), b: names.indexOf("b") };
  if (column.L < 0 || column.a < 0 || column.b < 0) {
    throw new Error("Это не выгрузка колориметра: нет колонок L, a, b");
  }

  const waves = names
    .map((n, index) => ({ index, nm: Number(/^(\d{3})nm$/.exec(n)?.[1] ?? NaN) }))
    .filter((w) => Number.isFinite(w.nm));

  const report: DeviceReport = { rows: [], errors: [] };
  lines.forEach((source, index) => {
    if (index <= headerAt || !source.trim()) return;
    const line = index + 1;
    const cells = splitCsvLine(source, delimiter);
    const lab = { L: number(cells[column.L]), a: number(cells[column.a]), b: number(cells[column.b]) };
    if (![lab.L, lab.a, lab.b].every(Number.isFinite)) {
      return void report.errors.push({ line, reason: "L, a, b должны быть числами" });
    }
    if (lab.L < 0 || lab.L > 100 || Math.abs(lab.a) > 128 || Math.abs(lab.b) > 128) {
      return void report.errors.push({ line, reason: "L, a, b вне допустимого диапазона" });
    }

    const values = waves.map((w) => number(cells[w.index]) || 0);
    const first = values.findIndex((v) => v > 0);
    let last = values.length - 1;
    while (last >= 0 && !(values[last]! > 0)) last -= 1;

    report.rows.push({
      line,
      name: (column.name >= 0 ? cells[column.name] : "")?.trim() || `Замер ${line - 1}`,
      lab,
      spectrum:
        first >= 0
          ? { start: waves[first]!.nm, step: (waves[1]?.nm ?? 370) - (waves[0]?.nm ?? 360), values: values.slice(first, last + 1) }
          : undefined,
    });
  });
  return report;
}

/** Подсказка по названию; всё можно поправить перед сохранением. */
export function guessKind(name: string): { itemType: ItemType; material: Material } {
  const words = name.toLowerCase().replace(/ё/g, "е").split(/[^а-яa-z]+/).filter(Boolean);
  const has = (pattern: RegExp): boolean => words.some((w) => pattern.test(w));

  const floor = has(/^(пол|пола|полу|паркет\S*|ламинат\S*)$/);
  const itemType: ItemType = has(/^потол/)
    ? "ceiling"
    : has(/^(стен|обои|обоев)/)
      ? "walls"
      : floor
        ? "floor"
        : has(/^(полк|полок|шкаф|стол|стул|диван|кресл|комод|кроват|тумб|фасад|двер|столешниц)/)
          ? "furniture"
          : has(/^(плед|покрывал|подушк|штор|ковер|ковр|ткан|скатерт|полотен|белье)/)
            ? "textile"
            : has(/^(плитк|плиток|кафел)/)
              ? "walls"
              : "decor";

  const material: Material = has(/^(плитк|плиток|кафел|керам|ваз|посуд|фарфор)/)
    ? "ceramic"
    : has(/^(плед|покрывал|подушк|штор|ковер|ковр|ткан|скатерт|полотен|белье|обивк|диван|кресл)/)
      ? "fabric"
      : has(/^(краск|колер|стен|потол|выкрас)/)
        ? "paint"
        : has(/^(дерев|паркет|ламинат|дуб|орех|ясен|фанер|столешниц)/)
          ? "wood"
          : "other";

  return { itemType, material };
}

/** Уже загруженный замер: те же L, a, b с точностью до округления. */
export const sameLab = (x: Lab, y: Lab): boolean =>
  Math.abs(x.L - y.L) < 0.05 && Math.abs(x.a - y.a) < 0.05 && Math.abs(x.b - y.b) < 0.05;
