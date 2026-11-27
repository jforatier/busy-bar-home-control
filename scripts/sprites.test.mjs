import { test } from "node:test";
import assert from "node:assert/strict";
import { inflateSync } from "node:zlib";
import { anim, png } from "./sprites.mjs";

const grid = (c) => Array.from({ length: 16 }, (_, y) => Array.from({ length: 16 }, (_, x) => ((x + y) % 2 ? c : null)));

test(".anim: the firmware's bicycle1 header, two sections over every frame, raw BGRA frames", () => {
  const b = anim([grid("#102030"), grid("#405060")], 6);
  assert.equal(b.toString("latin1", 0, 8), "bicycle1");
  assert.deepEqual([b[9], b[10], b[11], b[16]], [16, 16, 2, 6]); // width, height, argb8888, fps
  const sectionsLen = b.readUInt32LE(18), framesLen = b.readUInt32LE(22);
  assert.deepEqual([b.readUInt32LE(26), b.readUInt32LE(30)], [2, 2]); // sections, frames
  assert.equal(b.length, 34 + sectionsLen + framesLen);
  // First section "default": frames 0..1, starting right after the sections.
  assert.deepEqual([b.readUInt32LE(34), b.readUInt32LE(38), b.readUInt32LE(42)], [0, 1, 34 + sectionsLen]);
  const f = 34 + sectionsLen;
  assert.deepEqual([b[f], b.readUInt16LE(f + 1), b.readUInt16LE(f + 3)], [0x10, 0, 1024]); // raw pixels, full mask
  assert.deepEqual([...b.subarray(f + 5 + 4, f + 5 + 8)], [0x30, 0x20, 0x10, 255], "pixel (1,0) stored as BGRA, opaque");
  assert.equal(b[f + 5 + 3], 0, "pixel (0,0) transparent");
});

test("png: a valid RGBA PNG whose pixels match the grid", () => {
  const b = png(grid("#FF8000"));
  assert.deepEqual([...b.subarray(0, 8)], [137, 80, 78, 71, 13, 10, 26, 10]);
  assert.deepEqual([b.readUInt32BE(16), b.readUInt32BE(20), b[24], b[25]], [16, 16, 8, 6]);
  const raw = inflateSync(b.subarray(41, 41 + b.readUInt32BE(33)));
  assert.deepEqual([...raw.subarray(1 + 4, 1 + 8)], [255, 128, 0, 255]);
});

import { stills, loops, ambients, AMBIENT_BOX, shade, grey16, MINI8 } from "./art.mjs";

test("art: every icon is 16x16, every ambient fits its box", () => {
  const frames = [...Object.entries(stills()), ...Object.entries(loops()).flatMap(([k, [f]]) => f.map((g) => [k, g]))];
  for (const [k, g] of frames) {
    assert.ok(g.length === 16 && g.every((r) => r.length === 16), k);
  }
  for (const [k, [f, fps]] of Object.entries(ambients())) {
    const box = AMBIENT_BOX[k] ?? AMBIENT_BOX.wide;
    assert.ok(fps <= 8, `${k}: calm`);
    for (const g of f) assert.ok(g.length === box.h && g.every((r) => r.length === box.w), `${k}: ${box.w}x${box.h}`);
  }
  for (const g of Object.values(MINI8)) assert.ok(g.length === 8 && g.every((r) => r.length === 8));
});

test("art: shading keeps partial alpha; the back gets at most 16 greys", () => {
  const g = Array.from({ length: 16 }, () => Array(16).fill(null));
  g[5][5] = "#FFD04080";
  assert.match(shade(g)[5][5], /^#[0-9A-F]{6}80$/);
  const greys = new Set(grey16(loops().smoke[0][0]).flat().filter(Boolean));
  assert.ok(greys.size <= 16 && [...greys].every((c) => c.slice(1, 3) === c.slice(3, 5)));
});
