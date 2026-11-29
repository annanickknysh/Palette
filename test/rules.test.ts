import test from "node:test";
import assert from "node:assert/strict";

import {
  DEFAULT_THRESHOLDS,
  checkCompatibility,
  normalizeShares,
  type RuleColor,
} from "../src/rules/compat.js";

const walls: RuleColor = { role: "walls", label: "Стена", lab: { L: 86.2, a: 1.4, b: 8.6 } };
const floor: RuleColor = { role: "floor", label: "Паркет", lab: { L: 60.1, a: 6.7, b: 19.2 } };
const sofa: RuleColor = { role: "furniture", label: "Диван", lab: { L: 48.3, a: -5.2, b: -1.8 } };
const accent: RuleColor = { role: "accent", label: "Ваза", lab: { L: 55, a: 40, b: 35 } };

test("стены и пол: рабочий контраст по светлоте", () => {
  const checks = checkCompatibility([walls, floor], [55, 20]);
  const lightness = checks.find((c) => c.id === "lightness");
  assert.ok(lightness);
  assert.equal(lightness!.level, "ok");
  assert.match(lightness!.text, /рабочий контраст/);
});

test("два близких по светлоте цвета — риск слияния", () => {
  const a: RuleColor = { role: "walls", label: "Стена", lab: { L: 70, a: 0, b: 0 } };
  const b: RuleColor = { role: "floor", label: "Пол", lab: { L: 68, a: 0, b: 0 } };
  const checks = checkCompatibility([a, b]);
  const lightness = checks.find((c) => c.id === "lightness");
  assert.equal(lightness!.level, "risk");
  assert.match(lightness!.text, /сливаются/);
});

test("тёплое и холодное рядом — противовес", () => {
  const checks = checkCompatibility([walls, sofa]);
  const temp = checks.find((c) => c.id === "temperature");
  assert.ok(temp);
  assert.equal(temp!.level, "ok");
  assert.match(temp!.text, /противовес/);
});

test("один насыщенный акцент — норма, два — предупреждение", () => {
  const one = checkCompatibility([walls, accent]).find((c) => c.id === "chroma");
  assert.equal(one!.level, "ok");

  const second: RuleColor = { role: "textile", label: "Подушка", lab: { L: 52, a: -35, b: 30 } };
  const two = checkCompatibility([walls, accent, second]).find((c) => c.id === "chroma");
  assert.equal(two!.level, "warn");
});

test("пороги применяются из настроек", () => {
  const strict = {
    ...DEFAULT_THRESHOLDS,
    lightness: { mergeBelow: 30, softBelow: 50, workingBelow: 80 },
  };
  const checks = checkCompatibility([walls, floor], [], strict);
  const lightness = checks.find((c) => c.id === "lightness");
  // разница LRV около 42: при строгих порогах это уже «мягкий/резкий», но не слияние
  assert.equal(lightness!.level, "warn");

  const veryStrict = {
    ...DEFAULT_THRESHOLDS,
    lightness: { mergeBelow: 45, softBelow: 60, workingBelow: 80 },
  };
  const risk = checkCompatibility([walls, floor], [], veryStrict).find(
    (c) => c.id === "lightness",
  );
  assert.equal(risk!.level, "risk");
});

test("доли нормируются к 100", () => {
  const { values, adjusted } = normalizeShares([60, 50, 30]);
  assert.equal(adjusted, true);
  assert.ok(Math.abs(values.reduce((s, v) => s + v, 0) - 100) < 1e-9);
  assert.ok(Math.abs(values[0]! - 42.857) < 0.01);
});

test("нулевые доли распределяются поровну", () => {
  const { values } = normalizeShares([0, 0, 0, 0]);
  assert.deepEqual(values, [25, 25, 25, 25]);
});

test("сумма ровно 100 — без предупреждения", () => {
  const checks = checkCompatibility([walls], [100]);
  const shares = checks.find((c) => c.id === "shares");
  assert.equal(shares!.level, "ok");
});
