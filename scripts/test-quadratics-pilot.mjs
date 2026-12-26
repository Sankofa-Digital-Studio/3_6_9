import assert from "node:assert/strict";
import { test } from "node:test";
import { items, markRoots, rubric, createPractice } from "../pilot/quadratics.mjs";

import { webcrypto } from "node:crypto";
import { openPracticeStore } from "../pilot/quadratics.mjs";

test("encrypted storage rejects tampering, stale tabs, quota failures and resurrection", async () => {
  let value = null, full = false;
  const storage = {getItem:()=>value, removeItem:()=>{value=null;},
    setItem:(_,v)=>{if(full) throw Error("quota"); value=v;}};
  const env = {crypto:webcrypto,navigator:{locks:{request:(_,run)=>run()}}};
  const open = code=>openPracticeStore(code, storage, env);
  const a = await open();
  const p = createPractice();
  await a.save(p.snapshot());
  const b = await open(a.code);
  p.submit(["2","3"]);
  await a.save(p.snapshot());
  assert.ok(!value.includes(a.code) && !value.includes("itemId"));
  await assert.rejects(b.save(p.snapshot()));
  await assert.rejects(b.erase());
  full = true;
  await assert.rejects(a.save(p.snapshot()));
  full = false;
  assert.deepEqual((await open(a.code)).saved,p.snapshot());
  const good = value;
  value = (value[0] === "a" ? "b" : "a") + value.slice(1);
  await assert.rejects(open(a.code));
  value = good;
  const stale = await open(a.code);
  await a.erase();
  await assert.rejects(stale.save(p.snapshot()));
  await assert.rejects(a.save(p.snapshot()));
  await assert.rejects(open(a.code));
  assert.equal(value,null);
  const fresh = await open();
  const writing = fresh.save(p.snapshot());
  await fresh.erase();
  await assert.rejects(writing);
  assert.equal(value,null);
  const active = await open();
  await active.save(p.snapshot());
  await assert.rejects(active.save(createPractice().snapshot()));
});

test("replay preserves guided history without answers and rejects invalid evidence", () => {
  const p = createPractice();
  p.submit(["2","3"]);
  p.advance();
  p.submit(["","1"]);
  p.submit(["4","-1"]);
  p.submit(["1","-4"]);
  const s = p.snapshot();
  assert.equal(s.events.length,4);
  assert.deepEqual(Object.keys(s.events[2]), ["itemId","score","pattern"]);
  assert.deepEqual(createPractice(JSON.parse(JSON.stringify(s))).status(),p.status());
  for (const bad of [null,{...s,rubricVersion:"old"},{...s,events:s.events.slice(1)},
    {...s,events:[{...s.events[0],pattern:"duplicate"}]}]) assert.throws(()=>createPractice(bad));
});

test("personalised support requires matching first tries on separate items and survives replay", () => {
  for (const [a,b,tip] of [
    [["1","1"],["6","6"],"two lines"],
    [["4","-1"],["5","-6"],"undoing"],
    [["4","1"],["5","6"],"Keep the root"],
  ]) {
    const p = createPractice();
    p.submit(["2","3"]); p.advance();
    p.submit(a); p.submit(a);
    assert.deepEqual(p.status().support, []);
    p.submit(["1","-4"]); p.advance();
    const other = createPractice(p.snapshot());
    other.submit(["8","9"]); other.submit(b);
    assert.deepEqual(other.status().support, []);
    assert.ok(p.submit(b).repeated);
    assert.equal(p.submit(b).repeated,false);
    const restored = createPractice(p.snapshot()).status();
    assert.equal(restored.support.length,1);
    assert.ok(restored.support[0].includes(tip));
    assert.equal(restored.independent,0);
  }
});

test("all fresh items have distinct roots and consistent equations", () => {
  assert.equal(new Set(items.flatMap(i => i.roots)).size, items.length * 2);
  assert.equal(new Set(items.map(i => i.id)).size, items.length);
  for (const {prompt, roots} of items) {
    const [,b,c] = prompt.replaceAll("−","-").replaceAll(" ","").match(/x²([+-]\d+)x([+-]\d+)=0/);
    for (const x of roots) assert.equal(x*x + Number(b)*x + Number(c), 0);
  }
});

test("all 16 first-attempt paths resist duplicate submissions, invalid input and guided replays", () => {
  for (let mask = 0; mask < 16; mask++) {
    const p = createPractice();
    assert.equal(p.advance(), false);
    assert.equal(p.submit(["2","3"]).independent, 0);
    let count = 0;
    for (let i = 1; i < items.length && count < 2; i++) {
      assert.equal(p.advance(), true);
      assert.equal(p.advance(), false);
      assert.equal(p.submit(["","1"]).score, null);
      const hit = Boolean(mask & (1 << (i-1)));
      if (!hit) {
        p.submit(["0","0"]);
        assert.equal(p.advance(), false);
      } else count++;
      for (let j = 0; j < 3; j++) {
        const r = p.submit(items[i].roots.map(String));
        assert.equal(r.independent, count);
        assert.equal(r.guided, !hit);
        assert.equal(r.ready, count === 2);
      }
    }
    assert.equal(p.advance(), false);
    assert.equal(p.status().exhausted, count < 2);
  }
});

test("only distinct first attempts corroborate a pattern", () => {
  const p = createPractice();
  p.submit(["2","3"]);
  p.advance();
  for (let i = 0; i < 3; i++) assert.equal(p.submit(["4","-1"]).repeated, false);
  p.submit(["1","-4"]);
  p.advance();
  assert.equal(p.submit(["5","-6"]).repeated, true);
  assert.equal(createPractice().status().independent, 0);
});

test("all decisions identify their item and immutable rubric, including rejected input", () => {
  assert.ok(Object.isFrozen(rubric));
  for (const pair of [["", "2"], ["5", "6"], ["2", "2"], ["3", "2"]]) {
    const result = markRoots(items[0], pair);
    assert.equal(result.rubricVersion, "quadratics-roots/1.0.0");
    assert.equal(result.itemId, "quadratics-elim15-v1");
    assert.equal(result.maxScore, 2);
  }
});

// Keep the original review fixtures independent of future item changes.
const reviewed = [items[0], Object.freeze({ id: "quadratics-elim18-v1",
  roots: Object.freeze([-4, 3]), hint: "Check by substitution." })];
const cases = [
  [0, ["2", "3"], 2],
  [0, ["3", "2"], 2],
  [0, [" +02 ", "3"], 2],
  [0, ["2", "2"], 1],
  [0, ["-2", "-3"], 0],
  [0, ["", "3"], null],
  [0, ["2e0", "3"], null],
  [0, ["2.0", "3"], null],
  [1, ["-4", "3"], 2],
  [1, ["3", "-4"], 2],
  [1, ["-4", "-4"], 1],
  [1, ["4", "3"], 1],
  [1, ["9", "8"], 0],
  [1, ["\u22124", "3"], 2],
  [1, ["9".repeat(310), "3"], null],
];

for (const [index, [item, answers, score]] of cases.entries()) {
  test(`marking review case ${index + 1} for ${items[item].stage}`, () => {
    const result = markRoots(reviewed[item], answers);
    assert.equal(result.score, score);
    const miss = item === 0 ? "check-factor-signs" : "check-by-substitution";
    assert.equal(result.gap, score === 1 ? "check-both-factors" : score === 0 ? miss : null);
  });
}

test("malformed and unsafe pairs never receive a mark or a gap", () => {
  for (const answers of [
    null, "23", ["2"], ["2", "3", "4"], [2, "3"], [, "3"], [null, "3"],
    ["--4", "3"], ["\u2212 4", "3"], ["3", "9007199254740992"], ["-9007199254740992", "3"],
  ]) {
    const result = markRoots(items[1], answers);
    assert.equal(result.score, null);
    assert.equal(result.gap, null);
  }
});

test("safe integer boundaries remain valid attempts", () => {
  for (const n of [Number.MAX_SAFE_INTEGER, Number.MIN_SAFE_INTEGER]) {
    assert.equal(markRoots(items[1], ["1", String(n)]).score, 1);
  }
});

test("accepts reversed roots and negative integers", () => {
  assert.equal(markRoots(items[0], [" 3 ", "2"]).score, 2);
  assert.equal(markRoots(items[1], ["1", "-4"]).score, 2);
});

test("handles duplicate roots, misconceptions and missing input", () => {
  assert.equal(markRoots(items[0], ["2", "2"]).gap, "check-both-factors");
  assert.equal(markRoots(items[1], ["4", "-3"]).gap, "check-by-substitution");
  assert.equal(markRoots(items[0], ["", "3"]).score, null);
});

test("pattern clues are order independent and avoid diagnosing ambiguous misses", () => {
  for (const [a,b,pattern] of [
    ["4","-1","factor-constants"], ["4","1","one-sign-reversed"],
    ["-4","-4","duplicate"], ["9","9","duplicate"], ["-4","3",null],
    ["-4","4",null], ["9","8",null], ["−4","1",null], ["","1",null],
  ]) {
    for (const pair of [[a,b],[b,a]]) assert.equal(markRoots(items[1], pair).pattern, pattern);
  }
});

test("ELIM 18 requires fresh roots and checks both by substitution", () => {
  const [first, second] = items;
  assert.equal(second.id, "quadratics-elim18-v2");
  assert.match(second.prompt, /x² \+ 3x − 4 = 0/);
  assert.equal(new Set(second.roots).size, 2);
  for (const x of second.roots) {
    assert.equal(x*x + 3*x - 4, 0);
    assert.ok(!first.roots.includes(x));
  }
  assert.equal(markRoots(second, first.roots.map(String)).score, 0);
  assert.equal(markRoots(second, ["−4", "1"]).score, 2);
  assert.equal(markRoots(second, ["-4", "3"]).score, 1);
  assert.equal(markRoots(second, ["1", "1"]).score, 1);
  assert.equal(markRoots(second, ["9".repeat(310), "1"]).score, null);
});
