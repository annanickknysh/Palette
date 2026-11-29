import test from "node:test";
import assert from "node:assert/strict";

import { guessKind, parseDeviceCsv, sameLab } from "../src/data/device.js";

const header = ['name', 'L', 'a', 'b', ...Array.from({ length: 43 }, (_, i) => `${360 + i * 10}nm`)]
  .map((c) => `"${c}"`)
  .join(",");
const row = (name: string, lab: string[]) =>
  [`"${name}"`, ...lab.map((v) => `"${v}"`), ...Array.from({ length: 43 }, (_, i) => (i >= 4 && i <= 34 ? `"${10 + i}.50"` : "0"))].join(",");

test("выгрузка колориметра: названия, Lab и спектр 400–700", () => {
  const report = parseDeviceCsv([header, row("цвет, плитки", ["59.64", "5.68", "-16.37"]), "", row("x", ["", "1", "1"])].join("\r\n"));
  assert.equal(report.rows.length, 1);
  const first = report.rows[0]!;
  assert.equal(first.name, "цвет, плитки");
  assert.deepEqual(first.lab, { L: 59.64, a: 5.68, b: -16.37 });
  assert.equal(first.spectrum!.start, 400);
  assert.equal(first.spectrum!.step, 10);
  assert.equal(first.spectrum!.values.length, 31);
  assert.equal(first.spectrum!.values[0], 14.5);
  assert.deepEqual(report.errors.map((e) => e.line), [4]);
});

test("чужой CSV отклоняется", () => {
  assert.throws(() => parseDeviceCsv("system;code\nAnnaN;1"), /не выгрузка колориметра/);
});

test("подсказки типа и материала по названию", () => {
  assert.deepEqual(guessKind("цвет плитки"), { itemType: "walls", material: "ceramic" });
  assert.deepEqual(guessKind("колер для полок"), { itemType: "furniture", material: "paint" });
  assert.deepEqual(guessKind("Плитка на пол"), { itemType: "floor", material: "ceramic" });
  assert.deepEqual(guessKind("Покрывало"), { itemType: "textile", material: "fabric" });
  assert.deepEqual(guessKind("Паркет"), { itemType: "floor", material: "wood" });
  assert.deepEqual(guessKind("что-то"), { itemType: "decor", material: "other" });
});

test("повторная загрузка распознаётся по Lab", () => {
  assert.ok(sameLab({ L: 59.64, a: 5.68, b: 16.37 }, { L: 59.6, a: 5.7, b: 16.4 }));
  assert.ok(!sameLab({ L: 59.64, a: 5.68, b: 16.37 }, { L: 59.64, a: 5.68, b: 17 }));
});
