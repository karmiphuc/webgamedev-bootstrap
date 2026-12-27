// node --test run.test.mjs
import assert from "node:assert/strict";
import { test } from "node:test";
import { count } from "./duel.mjs";
import { signTest } from "./lib.mjs";
import { tally } from "./run.mjs";

const key = [
  { n: 1, kind: "test", size: "close", left: "scans", right: "patina" },
  { n: 2, kind: "test", size: "close", left: "patina", right: "scans" },
  { n: 3, kind: "test", size: "whole", left: "patina", right: "scans" },
  { n: 4, kind: "control", size: "close", left: "flat", right: "scans" },
  { n: 5, kind: "same", size: "close", left: "scans", right: "scans" },
];

test("a vote goes to what stood on that side, not to the side", () => {
  const t = tally(key, { 1: "L", 2: "L", 3: "T", 4: "R", 5: "T" });
  assert.deepEqual(t.close, { of: 2, tie: 0, scans: 1, patina: 1 });
  assert.deepEqual(t.whole, { of: 1, tie: 1 });
  assert.deepEqual(t.all, { of: 3, tie: 1, scans: 1, patina: 1 });
  assert.deepEqual(t.control, { of: 1, tie: 0, scans: 1 });
  assert.deepEqual(t.same, { of: 1, tie: 1 });
});

test("the sign test gives the known values", () => {
  assert.equal(signTest(0, 0), 1);
  assert.equal(signTest(5, 5), 1);
  assert.equal(signTest(5, 0), 0.0625);
  assert.equal(signTest(6, 0), 0.03125);
  assert.ok(Math.abs(signTest(13, 3) - 0.021270751953125) < 1e-12);
  assert.equal(signTest(3, 13), signTest(13, 3));
});

test("a duel counts views and the last choice apart", () => {
  const key = [
    { n: 1, kind: "whole", left: "patina", right: "anymechs" },
    { n: 2, kind: "close", left: "anymechs", right: "patina" },
    { n: 3, kind: "final", left: "patina", right: "anymechs" },
  ];
  assert.deepEqual(count(key, { 1: "L", 2: "T", 3: "R" }), { whole: { tie: 0, patina: 1 }, close: { tie: 1 }, final: "anymechs" });
});
