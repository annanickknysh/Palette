/** Разбор CSV справочника с построчным отчётом. */
import type { Lab, PaletteSystem } from "../model/types.js";

export interface CsvColor {
  system: PaletteSystem;
  code: string;
  name?: string;
  edition?: string;
  lab: Lab;
}

export interface CsvReport {
  rows: CsvColor[];
  duplicates: Array<{ line: number; code: string }>;
  errors: Array<{ line: number; reason: string }>;
}

const SYSTEMS: Record<string, PaletteSystem> = {
  annan: "AnnaN",
  ncs: "AnnaN",
  annat: "AnnaT",
  tikkurila: "AnnaT",
  annad: "AnnaD",
  dulux: "AnnaD",
};

/** Делит строку с учётом кавычек: "a;b";c → ['a;b', 'c']. */
export function splitCsvLine(line: string, delimiter: string): string[] {
  const cells: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"' && cell.trim() === "") {
      quoted = true;
      cell = "";
    } else if (ch === delimiter) {
      cells.push(cell.trim());
      cell = "";
    } else cell += ch;
  }
  cells.push(cell.trim());
  return cells;
}

export const colorKey = (c: { system: string; code: string }): string =>
  `${c.system}|${c.code.replace(/\s+/g, " ").trim().toUpperCase()}`;

function parseNumber(raw: string | undefined): number {
  const text = (raw ?? "").replace("−", "-").replace(",", ".").trim();
  return text === "" ? NaN : Number(text);
}

export function parsePaletteCsv(
  text: string,
  existing: ReadonlyArray<{ system: string; code: string }> = [],
): CsvReport {
  const report: CsvReport = { rows: [], duplicates: [], errors: [] };
  const lines = text.replace(/^﻿/, "").split(/\r?\n/);
  const first = lines.find((l) => l.trim()) ?? "";
  const delimiter = first.includes(";") ? ";" : first.includes("\t") ? "\t" : ",";
  const known = new Set(existing.map(colorKey));

  lines.forEach((source, index) => {
    const line = index + 1;
    if (!source.trim()) return;
    const [rawSystem = "", code = "", name, rawL, rawA, rawB, edition] = splitCsvLine(source, delimiter);
    if (["system", "система"].includes(rawSystem.toLowerCase())) return;

    const fail = (reason: string): void => void report.errors.push({ line, reason });
    const system = SYSTEMS[rawSystem.toLowerCase()];
    if (!system) return fail(`неизвестная система «${rawSystem}»`);
    if (!code) return fail("нет кода цвета");
    const lab = { L: parseNumber(rawL), a: parseNumber(rawA), b: parseNumber(rawB) };
    if (![lab.L, lab.a, lab.b].every(Number.isFinite)) return fail("L, a, b должны быть числами");
    if (lab.L < 0 || lab.L > 100) return fail("L вне диапазона 0…100");
    if (Math.abs(lab.a) > 128 || Math.abs(lab.b) > 128) return fail("a или b вне диапазона ±128");

    const key = colorKey({ system, code });
    if (known.has(key)) return void report.duplicates.push({ line, code });
    known.add(key);
    report.rows.push({
      system,
      code,
      name: name || undefined,
      edition: edition || (system === "AnnaN" ? "NCS 2050" : undefined),
      lab,
    });
  });
  return report;
}
