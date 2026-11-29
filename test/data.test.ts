import test from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";

import { applyGains, solveCorrection } from "../src/color/correct.js";
import { labToRgb, rgbToLab, temperatureOf } from "../src/color/lab.js";
import { deltaE2000 } from "../src/color/deltaE.js";
import { createZip, crc32, readZip } from "../src/data/zip.js";
import { parsePaletteCsv } from "../src/data/csv.js";
import { getPhotos, makeCover, withPhotos } from "../src/data/photos.js";
import { buildBackup, mergeBackup, needsBackup, parseBackup, type BackupData } from "../src/data/backup.js";

/** Фото 40×40: «стена» с шумом и сильным жёлтым оттенком. */
function photo(): Uint8ClampedArray {
  const data = new Uint8ClampedArray(40 * 40 * 4);
  for (let i = 0; i < 40 * 40; i += 1) {
    const n = (i * 37) % 23;
    data.set([190 + n, 160 + n, 90 + n, 255], i * 4);
  }
  return data;
}

function circleMean(data: Uint8ClampedArray): { r: number; g: number; b: number } {
  const lin = (v: number) => (v / 255 <= 0.04045 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  const enc = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
  const sum = [0, 0, 0];
  let n = 0;
  for (let y = 0; y < 40; y += 1) {
    for (let x = 0; x < 40; x += 1) {
      if ((x - 20) ** 2 + (y - 20) ** 2 > 100) continue;
      for (let c = 0; c < 3; c += 1) sum[c]! += lin(data[(y * 40 + x) * 4 + c]!);
      n += 1;
    }
  }
  return { r: enc(sum[0]! / n), g: enc(sum[1]! / n), b: enc(sum[2]! / n) };
}

test("пипетка: кружок становится измеренным цветом даже при сильной правке", () => {
  for (const target of [
    { L: 86.2, a: 1.4, b: 8.6 },
    { L: 29.1, a: 0.7, b: -19 }, // за пределами прежнего ограничения 0.55–1.8
  ]) {
    const data = photo();
    const result = solveCorrection(data, 40, 40, { x: 20, y: 20, radius: 10 }, target);
    applyGains(data, result.gains);
    assert.ok(deltaE2000(rgbToLab(circleMean(data)), target) < 1.5);
    assert.ok(result.deltaE < 1);
  }
});

test("пипетка: недостижимый цвет и сильная правка помечаются", () => {
  const result = solveCorrection(photo(), 40, 40, { x: 20, y: 20, radius: 10 }, { L: 50, a: -100, b: 20 });
  assert.equal(result.outOfGamut, true);
  assert.equal(result.strong, true);
});

test("пипетка: поправка к тому же цвету почти ничего не меняет", () => {
  const data = new Uint8ClampedArray(40 * 40 * 4);
  const rgb = labToRgb({ L: 60, a: 5, b: 15 });
  for (let i = 0; i < 1600; i += 1) data.set([rgb.r, rgb.g, rgb.b, 255], i * 4);
  const { gains, strong } = solveCorrection(data, 40, 40, { x: 5, y: 5, radius: 4 }, { L: 60, a: 5, b: 15 });
  assert.equal(strong, false);
  for (const g of gains) assert.ok(Math.abs(g - 1) < 0.03);
});

test("фильтр оттенков по b*", () => {
  assert.equal(temperatureOf({ L: 50, a: 0, b: 6 }), "warm");
  assert.equal(temperatureOf({ L: 50, a: 0, b: -6 }), "cool");
  assert.equal(temperatureOf({ L: 50, a: 30, b: 0 }), "neutral");
});

test("zip: эталонный CRC, чтение своего и сжатого архива", async () => {
  const encoder = new TextEncoder();
  assert.equal(crc32(encoder.encode("123456789")), 0xcbf43926);
  const files = await readZip(createZip([{ name: "фото/а.txt", data: encoder.encode("привет") }]));
  assert.equal(new TextDecoder().decode(files.get("фото/а.txt")), "привет");

  // Пересобранный архиватором файл (deflate) тоже должен читаться.
  const plain = encoder.encode("abc".repeat(100));
  const packed = new Uint8Array(deflateRawSync(plain));
  const zip = createZip([{ name: "x", data: packed }]);
  const view = new DataView(zip.buffer);
  const central = view.getUint32(zip.length - 22 + 16, true);
  view.setUint16(central + 10, 8, true);
  view.setUint32(central + 16, crc32(plain), true);
  assert.deepEqual((await readZip(zip)).get("x"), plain);
});

test("csv: отчёт по строкам, дубли и ошибки", () => {
  const report = parsePaletteCsv(
    [
      "system;code;name;L;a;b;edition",
      'AnnaN;S 3010-Y70R;"Беж; тёплый";68,4;8,9;14,2;',
      "AnnaN;s 3010-y70r;;68;8;14",
      "AnnaT;F476;;71.2;7.1;12.9",
      "AnnaT;F477;;;1;1",
      "Foo;1;;1;1;1",
      "AnnaD;X;;120;1;1",
    ].join("\n"),
    [{ system: "AnnaT", code: "F476" }],
  );
  assert.equal(report.rows.length, 1);
  assert.equal(report.rows[0]!.name, "Беж; тёплый");
  assert.equal(report.rows[0]!.edition, "NCS 2050");
  assert.equal(report.rows[0]!.lab.L, 68.4);
  assert.deepEqual(report.duplicates.map((d) => d.line), [3, 4]);
  assert.deepEqual(report.errors.map((e) => e.line), [5, 6, 7]);
});

const PIXEL = "data:image/jpeg;base64,/9j/4AAQSkZJRg==";

const sample = (): BackupData => ({
  apartments: [{ id: "a1", name: "Квартира" }],
  rooms: [{ id: "r1", apartmentId: "a1", name: "Спальня" }],
  cards: [
    { id: "c1", apartmentId: "a1", roomId: "r1", title: "Беж", photo: PIXEL, photoOriginal: PIXEL, updatedAt: "2026-11-01" },
  ],
  palette: [{ id: "p1", system: "AnnaN", code: "S 1500-N" }],
  roomItems: [{ id: "i1", roomId: "r1", role: "walls", cardId: "c1", share: 55 }],
});
const meta = { appVersion: "0.3.0", exportedAt: "2026-11-29T00:00:00Z" };

test("копия: фото переживают сохранение и восстановление, дубли не повторяются", async () => {
  const zip = await buildBackup(sample(), meta);
  const files = await readZip(zip);
  assert.equal([...files.keys()].filter((n) => n.startsWith("photos/")).length, 1);
  assert.deepEqual(await parseBackup(zip), sample());
});

test("копия: старый JSON читается, чужой и повреждённый файл отклоняются", async () => {
  const encode = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
  const old = await parseBackup(encode({ manifest: { app: "palette-apartment" }, ...sample() }));
  assert.equal(old.cards.length, 1);
  await assert.rejects(parseBackup(encode({ cards: [] })), /не резервная копия/);
  const zip = await buildBackup(sample(), meta);
  await assert.rejects(parseBackup(zip.slice(0, zip.length - 30)), /повреждён/);
});

test("объединение: одинаковое пропускается, новое побеждает, спорное остаётся в двух версиях", () => {
  const ids = () => "new";
  assert.equal(mergeBackup(sample(), sample(), ids).added, 0);

  const newer = sample();
  newer.cards[0] = { ...newer.cards[0]!, title: "Новее", updatedAt: "2026-11-02" };
  assert.equal(mergeBackup(sample(), newer, ids).updated, 1);
  assert.equal(mergeBackup(newer, sample(), ids).changes.cards.length, 0);

  const conflict = sample();
  conflict.cards[0] = { ...conflict.cards[0]!, title: "Другое" };
  const merged = mergeBackup(sample(), conflict, ids);
  assert.equal(merged.keptBoth, 1);
  assert.equal(merged.changes.cards[0]!.id, "new");
});

test("объединение на новом телефоне не плодит вторую «Квартиру»", () => {
  const empty: BackupData = { apartments: [{ id: "z", name: "Квартира" }], rooms: [], cards: [], palette: [], roomItems: [] };
  const merged = mergeBackup(empty, sample(), () => "new");
  assert.equal(merged.changes.apartments.length, 0);
  assert.equal(merged.changes.rooms[0]!.apartmentId, "z");
  assert.equal(merged.changes.cards[0]!.apartmentId, "z");
  assert.equal(merged.changes.roomItems.length, 1);
});

test("напоминание о копии", () => {
  const now = Date.parse("2026-11-29");
  assert.equal(needsBackup({ changes: 0, since: "2026-01-01", now }), false);
  assert.equal(needsBackup({ changes: 1, since: "2026-11-27", now }), false);
  assert.equal(needsBackup({ changes: 1, since: "2026-11-20", now }), true);
  assert.equal(needsBackup({ changes: 21, since: "2026-11-29", now }), true);
});

test("фото: старая карточка читается, порядок и оригиналы сохраняются", () => {
  const old = { photo: "A", photoOriginal: "A0" };
  assert.deepEqual(getPhotos(old), [{ src: "A", original: "A0" }]);
  const three = withPhotos(old, [...getPhotos(old), { src: "B" }, { src: "C", original: "C0" }]);
  assert.equal(three.photo, "A");
  assert.deepEqual(getPhotos(three).map((p) => p.src), ["A", "B", "C"]);
  const swapped = withPhotos(three, makeCover(getPhotos(three), 2));
  assert.equal(swapped.photo, "C");
  assert.equal(swapped.photoOriginal, "C0");
  assert.deepEqual(getPhotos(swapped).map((p) => p.src), ["C", "A", "B"]);
  assert.equal(withPhotos(three, []).photo, undefined);
  assert.equal(withPhotos(three, []).extraPhotos, undefined);
});

test("копия: все фото карточки попадают в папку photos и возвращаются", async () => {
  const data = sample();
  const other = "data:image/png;base64,iVBORw0KGgo=";
  data.cards[0] = { ...data.cards[0]!, extraPhotos: [{ photo: other, photoOriginal: PIXEL }] };
  const original = structuredClone(data);
  const zip = await buildBackup(data, meta);
  assert.deepEqual(data, original);
  const files = await readZip(zip);
  assert.equal([...files.keys()].filter((n) => n.startsWith("photos/")).length, 2);
  assert.ok(!new TextDecoder().decode(files.get("cards.json")).includes("base64"));
  const restored = await parseBackup(zip);
  assert.deepEqual((restored.cards[0] as any).extraPhotos, [{ photo: other, photoOriginal: PIXEL }]);
});
