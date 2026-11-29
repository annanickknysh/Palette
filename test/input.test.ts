import { test } from "node:test";
import assert from "node:assert/strict";
import { findByCode, labToHex, parseHex } from "../src/index.js";

test("HEX принимается с решёткой и без, обратно даёт тот же", () => {
  for (const hex of ["#A1B2C3", "000000", "#FFFFFF", "#B4415A", "#23706B"]) {
    const parsed = parseHex(hex)!;
    assert.equal(labToHex(parsed.lab), parsed.hex);
  }
  assert.equal(parseHex("#abc")!.hex, "#AABBCC");
  assert.equal(parseHex("12345"), null);
  assert.equal(parseHex("зелёный"), null);
});

const rows = [
  { system: "AnnaN", code: "S 2050-Y90R" },
  { system: "AnnaN", code: "S 2005-Y20R" },
  { system: "AnnaT", code: "F500", name: "Лён" },
];

test("код NCS ищется без приставок и пробелов", () => {
  for (const q of ["2050-y90r", "S2050-Y90R", "NCS S 2050-Y90R"]) {
    assert.equal(findByCode(rows, "AnnaN", q)[0]!.code, "S 2050-Y90R");
  }
  assert.equal(findByCode(rows, "AnnaN", "20").length, 2);
});

test("другая система и короткий запрос ничего не находят; по названию находится", () => {
  assert.deepEqual(findByCode(rows, "AnnaD", "F500"), []);
  assert.deepEqual(findByCode(rows, "AnnaT", "F"), []);
  assert.equal(findByCode(rows, "AnnaT", "лён")[0]!.code, "F500");
});
