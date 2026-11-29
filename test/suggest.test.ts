import { test } from "node:test";
import assert from "node:assert/strict";
import { countProblems, deltaE2000, hexToLab, inGamut, suggestColors, type RoomColor } from "../src/index.js";

const room: RoomColor[] = [
  { id: "w", role: "walls", lab: hexToLab("#E1D6C8") },
  { id: "f", role: "floor", lab: hexToLab("#AB8563") },
  { id: "s", role: "furniture", lab: hexToLab("#23706B") },
];

function check(next: string, others = room): void {
  const lab = hexToLab(next);
  assert.ok(countProblems(lab, others) > 0, "исходный цвет должен конфликтовать");
  const list = suggestColors(lab, others);
  assert.equal(list.length, 3);
  for (const s of list) {
    assert.equal(s.problems, 0);
    assert.equal(countProblems(s.lab, others), 0);
    assert.ok(inGamut(s.lab));
    assert.ok(s.change.length > 0);
  }
  for (let i = 0; i < list.length; i += 1) {
    for (let j = i + 1; j < list.length; j += 1) assert.ok(deltaE2000(list[i]!.lab, list[j]!.lab) >= 8);
  }
  console.log(next, list.map((s) => `${s.change} (${s.deltaE.toFixed(0)})`).join(" | "));
}

test("спорящая подушка получает три замены без конфликтов", () => check("#B4415A"));
test("сливающийся со стенами цвет получает три замены", () => check("#E0D5C9"));
test("без конфликта замен нет", () => assert.deepEqual(suggestColors(hexToLab("#5B4636"), room), []));
