import { test } from "node:test";
import assert from "node:assert/strict";
import { hexToLab, judgePair, tryOn, guessRole } from "../src/index.js";

const lab = (hex: string) => hexToLab(hex);

test("яркие далёкие оттенки спорят, порядок цветов не важен", () => {
  assert.equal(judgePair(lab("#B4415A"), lab("#23706B")).kind, "clash");
  assert.equal(judgePair(lab("#23706B"), lab("#B4415A")).kind, "clash");
});

test("один и тот же и одинаково светлые спокойные цвета сливаются", () => {
  assert.equal(judgePair(lab("#E1D6C8"), lab("#E1D6C8")).kind, "merge");
  assert.equal(judgePair(lab("#BFC7BB"), lab("#CBBFAE")).kind, "merge");
});

test("яркий на спокойном — акцент, спокойный рядом с ярким — спокойно", () => {
  assert.equal(judgePair(lab("#B4415A"), lab("#E1D6C8")).kind, "accent");
  assert.equal(judgePair(lab("#E1D6C8"), lab("#B4415A")).kind, "calm");
});

test("близкие оттенки — в тон", () => {
  assert.equal(judgePair(lab("#E1D6C8"), lab("#AB8563")).kind, "tone");
});

test("итог берёт самое заметное и ставит его первым", () => {
  const result = tryOn(lab("#B4415A"), [
    { id: "w", role: "walls", lab: lab("#E1D6C8") },
    { id: "s", role: "furniture", lab: lab("#23706B") },
  ])!;
  assert.equal(result.kind, "clash");
  assert.equal(result.pairs[0]!.id, "s");
});

test("в пустой комнате сравнивать не с чем", () => {
  assert.equal(tryOn(lab("#B4415A"), []), null);
});

test("роль по названию", () => {
  assert.equal(guessRole("Зал подушка на диване", "textile"), "pillow");
  assert.equal(guessRole("Плед", "textile"), "throw");
  assert.equal(guessRole("зал ковёр", "textile"), "rug");
  assert.equal(guessRole("Ваза на полке", "decor"), "vase");
  assert.equal(guessRole("Полка", "furniture"), "shelf");
  assert.equal(guessRole("Кухня пол", "walls"), "floor");
  assert.equal(guessRole("цвет пола", "walls"), "floor");
  assert.equal(guessRole("колер для полок", "walls"), "shelf");
  assert.equal(guessRole("Кухня обои фон", "walls"), "walls");
  assert.equal(guessRole("что-то", "decor"), "accent");
});
