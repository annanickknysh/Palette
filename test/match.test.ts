import test from "node:test";
import assert from "node:assert/strict";

import { findNearest, rankCards } from "../src/color/match.js";
import type { Lab, PaletteColor } from "../src/model/types.js";

const palette: PaletteColor[] = [
  {
    id: "n1",
    system: "AnnaN",
    edition: "NCS 2050",
    code: "S 3010-Y70R",
    lab: { L: 68.4, a: 8.9, b: 14.2 },
  },
  {
    id: "n2",
    system: "AnnaN",
    edition: "NCS 2050",
    code: "S 7010-R90B",
    lab: { L: 29.1, a: 0.7, b: -9.6 },
  },
  {
    id: "t1",
    system: "AnnaT",
    code: "4850",
    lab: { L: 71.2, a: 7.1, b: 12.9 },
  },
];

test("находит ближайший цвет в заданной системе", () => {
  const target: Lab = { L: 29.3, a: 0.8, b: -9.4 };
  const [best] = findNearest(target, palette, { system: "AnnaN" });
  assert.ok(best);
  assert.equal(best!.color.code, "S 7010-R90B");
  assert.ok(best!.deltaE < 1);
  assert.equal(best!.quality, "same");
});

test("возвращает ΔE и подпись, а не только код", () => {
  const target: Lab = { L: 68.5, a: 8.2, b: 14.6 };
  const [best] = findNearest(target, palette, { system: "AnnaT" });
  assert.ok(best);
  assert.equal(best!.color.system, "AnnaT");
  assert.ok(best!.deltaE > 0);
  assert.equal(typeof best!.qualityText, "string");
});

test("уважает maxDeltaE", () => {
  const target: Lab = { L: 50, a: -40, b: 30 };
  const result = findNearest(target, palette, { maxDeltaE: 5 });
  assert.equal(result.length, 0);
});

test("лимит работает", () => {
  const target: Lab = { L: 68.5, a: 8.2, b: 14.6 };
  const result = findNearest(target, palette, { limit: 2 });
  assert.equal(result.length, 2);
  assert.ok(result[0]!.deltaE <= result[1]!.deltaE);
});

test("ранжирование карточек по близости", () => {
  const cards = [
    { id: "c1", lab: { L: 30, a: 1, b: -9 } },
    { id: "c2", lab: { L: 80, a: 2, b: 5 } },
  ];
  const ranked = rankCards({ L: 29.3, a: 0.8, b: -9.4 }, cards, 3, 12);
  assert.equal(ranked[0]!.id, "c1");
  assert.equal(ranked.length, 1);
});
