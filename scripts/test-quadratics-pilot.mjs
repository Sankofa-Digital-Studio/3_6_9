import assert from "node:assert/strict";
import { test } from "node:test";
import { items, markRoots } from "../pilot/quadratics.mjs";

test("accepts reversed roots and negative integers", () => {
  assert.equal(markRoots(items[0], [" 3 ", "2"]).score, 2);
  assert.equal(markRoots(items[1], ["3", "-4"]).score, 2);
});

test("handles duplicate roots, misconceptions and missing input", () => {
  assert.equal(markRoots(items[0], ["2", "2"]).gap, "check-both-factors");
  assert.equal(markRoots(items[1], ["4", "-3"]).gap, "check-factor-signs");
  assert.equal(markRoots(items[0], ["", "3"]).score, null);
});
