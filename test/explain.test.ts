import { test } from "node:test";
import assert from "node:assert/strict";
import { checkCompatibility, explainCheck, fixCheck, hexToLab, type CheckId, type RuleColor } from "../src/index.js";

const c = (role: RuleColor["role"], hex: string, label: string): RuleColor => ({ role, lab: hexToLab(hex), label });
const level = (id: CheckId, colors: RuleColor[]) => checkCompatibility(colors).find((x) => x.id === id)?.level;

function fixes(id: CheckId, colors: RuleColor[]): void {
  assert.notEqual(level(id, colors), "ok", `${id} должна срабатывать`);
  const info = explainCheck(id, colors)!;
  assert.ok(info.why && info.advice && info.culprits.length);
  const list = fixCheck(id, colors);
  assert.ok(list.length > 0 && list.length <= 3, `${id}: ${list.length}`);
  for (const f of list) {
    assert.ok(info.culprits.includes(f.index));
    if (f.full) {
      assert.equal(level(id, colors.map((x, i) => (i === f.index ? { ...x, lab: f.lab } : x))) ?? "ok", "ok");
    }
  }
  console.log(id, list.map((f) => `${colors[f.index]!.label}: ${f.change}${f.full ? "" : " (шаг)"}`).join(" | "));
}

test("оттенки: противоположные цвета", () =>
  fixes("hue", [c("walls", "#E1D6C8", "стены"), c("furniture", "#23706B", "диван"), c("pillow", "#B4415A", "подушка")]));

test("насыщенность: несколько ярких", () =>
  fixes("chroma", [c("furniture", "#23706B", "диван"), c("pillow", "#D2362F", "подушка"), c("vase", "#2F5DBC", "ваза")]));

test("светлота: стены сливаются с полом", () =>
  fixes("lightness", [c("walls", "#B9A58E", "стены"), c("floor", "#AB9A82", "пол")]));

test("температура: только тёплые — есть объяснение и совет", () => {
  const colors = [c("walls", "#E1D6C8", "стены"), c("floor", "#AB8563", "пол"), c("textile", "#C8B9A6", "шторы")];
  assert.equal(level("temperature", colors), "warn");
  assert.match(explainCheck("temperature", colors)!.advice, /холодный/);
});

test("у нормы замен нет", () => {
  assert.deepEqual(fixCheck("hue", [c("walls", "#E1D6C8", "стены"), c("floor", "#AB8563", "пол")]), []);
});
