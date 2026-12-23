// Increment the version whenever scoring, interpretation or progression changes.
export const rubric = Object.freeze({
  version: "quadratics-roots/1.0.0",
  maxScore: 2,
  requiredIndependent: 2,
  rule: "One point per distinct correct root. Invalid pairs are unscored.",
});

export const items = [
  {
    id: "quadratics-elim15-v1",
    stage: "ELIM 15",
    prompt: "Solve x² − 5x + 6 = 0. Enter both roots.",
    roots: [2, 3],
    hint: "Find two numbers whose product is 6 and whose sum is −5. Then set each factor to zero.",
  },
  {
    id: "quadratics-elim18-v2",
    stage: "ELIM 18",
    prompt: "Solve x² + 3x − 4 = 0. Write both factors on paper, then enter the two roots.",
    roots: [-4, 1],
    hint: "The factor constants have opposite signs. They must multiply to −4 and add to 3.",
    retry: "Replace x with each guess in x² + 3x − 4. Only a result of zero confirms a root. Put parentheses around negative numbers.",
    worked: "You completed the transfer item. From (x + 4)(x − 1) = 0, set each factor to zero. Check both roots by substitution. For −4, (−4)² + 3(−4) − 4 = 16 − 12 − 4 = 0. For 1, 1² + 3(1) − 4 = 1 + 3 − 4 = 0.",
  },
  ...[[-5, 6], [7, 8], [-9, -10]].map(([a,b], index) => {
    const term = n => (n < 0 ? " − " : " + ") + Math.abs(n);
    const equation = "x²" + term(-(a+b)) + "x" + term(a*b);
    return {
      id: "quadratics-elim18-check-" + (index + 1) + "-v1",
      stage: "ELIM 18",
      prompt: "Solve " + equation + " = 0. Factorise on paper and enter both roots.",
      roots: [a,b],
      hint: "Look for two constants with product " + a*b + " and sum " + (-(a+b)) + ".",
      retry: "Substitute each guess into the original equation.",
      worked: "Both roots are correct. Check (x" + term(-a) + ")(x" + term(-b) +
        ") = 0 by expanding, then substitute each root into the original equation.",
    };
  }),
];

for (const item of items) {
  Object.freeze(item.roots);
  Object.freeze(item);
}
Object.freeze(items);

const coaching = Object.freeze({
  duplicate: "Use two lines. For (x − 11)(x + 12) = 0, set each bracket to zero separately. Check that the two values differ.",
  "factor-constants": "Practise undoing the constant. For x + 11 = 0, subtract 11 on both sides. Substitute the result to check that it gives zero.",
  "one-sign-reversed": "Keep the root that checks out. For the remaining bracket, try x − 12 = 0. Add 12 to both sides, then substitute to verify the sign.",
});

// Replay formative decisions, never input text or reflections.
export function createPractice(saved) {
  const events = [];
  const first = new Map();
  let index = 0;
  let solved = false;
  function status() {
    const independent = [...first.values()].filter(d => d.score === rubric.maxScore).length;
    const ready = independent >= rubric.requiredIndependent;
    const support = Object.entries(coaching).filter(([pattern]) =>
      [...first.values()].filter(d => d.pattern === pattern).length >= 2
    ).map(([,tip]) => tip);
    return { item: items[index], independent, ready, support,
      canAdvance: solved && !ready && index + 1 < items.length,
      exhausted: solved && !ready && index + 1 === items.length };
  }
  function record(score, pattern) {
    const item = items[index];
    const event = Object.freeze({ itemId: item.id, score, pattern });
    events.push(event);
    solved = score === rubric.maxScore;
    const fresh = index > 0 && !first.has(item.id);
    if (fresh) first.set(item.id, event);
    return fresh;
  }
  const practice = {
    status,
    snapshot: () => ({ schema: 1, rubricVersion: rubric.version, events: events.slice() }),
    submit(answers) {
      const item = items[index];
      const result = markRoots(item, answers);
      const fresh = result.score !== null && record(result.score, result.pattern);
      const repeated = fresh && result.pattern && [...first.values()].filter(d => d.pattern === result.pattern).length >= 2;
      return { ...result, ...status(), repeated: Boolean(repeated),
        guided: result.score === rubric.maxScore && index > 0 && first.get(item.id).score !== rubric.maxScore };
    },
    advance() {
      if (!status().canAdvance) return false;
      events.push(Object.freeze({ advance: items[index].id }));
      index++;
      solved = false;
      return true;
    },
  };
  if (saved !== undefined) {
    const reject = () => { throw new Error("Incompatible practice record"); };
    if (saved?.schema !== 1 || saved.rubricVersion !== rubric.version || !Array.isArray(saved.events)) reject();
    for (const e of saved.events) {
      if (e?.advance !== undefined) {
        if (e.advance !== items[index].id || !practice.advance()) reject();
      } else {
        if (e?.itemId !== items[index].id || ![0,1,2].includes(e.score)) reject();
        const allowed = [[null,"duplicate","factor-constants"], [null,"duplicate","one-sign-reversed"], [null]];
        if (!allowed[e.score].includes(e.pattern)) reject();
        record(e.score, e.pattern);
      }
    }
  }
  return practice;
}

// The random code is the key. Only its digest and authenticated ciphertext persist.
export async function openPracticeStore(code, storage = localStorage, env = window) {
  const { crypto, navigator } = env;
  if (!crypto.subtle || !navigator.locks) throw new Error("Secure storage unavailable");
  const fresh = code === undefined;
  const hex = bytes => Array.from(bytes, b => b.toString(16).padStart(2,"0")).join("");
  if (fresh) code = hex(crypto.getRandomValues(new Uint8Array(16)));
  if (!/^[a-f0-9]{32}$/.test(code)) throw new Error("Invalid code");
  const raw = Uint8Array.from(code.match(/../g), byte => parseInt(byte,16));
  const key = await crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt","decrypt"]);
  const name = "369.quadratics." + hex(new Uint8Array(await crypto.subtle.digest("SHA-256", raw)));
  let revision = storage.getItem(name);
  if (fresh !== (revision === null)) throw new Error("Record unavailable");
  let saved;
  if (!fresh) {
    const bytes = Uint8Array.from(atob(revision), c => c.charCodeAt(0));
    const plain = await crypto.subtle.decrypt({name:"AES-GCM",iv:bytes.slice(0,12)}, key, bytes.slice(12));
    saved = JSON.parse(new TextDecoder().decode(plain));
    createPractice(saved);
  }
  let history = saved?.events.map(e => JSON.stringify(e)) ?? [];
  async function commit(snapshot) {
    const expected = revision;
    let entries = [];
    let next = null;
    if (snapshot !== null) {
      snapshot = createPractice(snapshot).snapshot();
      entries = snapshot.events.map(e => JSON.stringify(e));
      if (history.some((e,i) => entries[i] !== e)) throw new Error("History conflict");
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const data = new TextEncoder().encode(JSON.stringify(snapshot));
      const encrypted = await crypto.subtle.encrypt({name:"AES-GCM",iv}, key, data);
      let binary = "";
      for (const byte of iv) binary += String.fromCharCode(byte);
      for (const byte of new Uint8Array(encrypted)) binary += String.fromCharCode(byte);
      next = btoa(binary);
    }
    await navigator.locks.request(name, () => {
      if (closed || storage.getItem(name) !== expected) throw new Error("Record changed");
      if (next === null) storage.removeItem(name);
      else storage.setItem(name, next);
      revision = next;
      history = entries;
      closed = next === null;
    });
  }
  let closed = false;
  return { code, saved,
    async save(snapshot) {
      if (closed || !snapshot) throw new Error("Closed");
      await commit(snapshot);
    },
    async erase() { await commit(null); closed = true; }
  };
}

function parseRoot(value) {
  if (typeof value !== "string") return null;
  const text = value.trim().replace(/^\u2212/, "-");
  if (!/^[+-]?\d+$/.test(text)) return null;
  const root = Number(text);
  return Number.isSafeInteger(root) ? root : null;
}

export function markRoots(item, answers) {
  const decision = { itemId: item.id, rubricVersion: rubric.version, maxScore: rubric.maxScore, pattern: null };
  const roots = Array.isArray(answers) && answers.length === item.roots.length
    ? Array.from(answers, parseRoot)
    : null;
  if (!roots || roots.includes(null)) {
    return { ...decision, score: null, gap: null, message: "Enter one integer in each field. Check for extra digits or symbols." };
  }

  const correct = new Set(roots.filter(root => item.roots.includes(root)));
  if (correct.size === item.roots.length) {
    return { ...decision, score: correct.size, gap: null, message: "Both roots are correct. Substitute them to check." };
  }

  // Describe observable answer patterns only. A single pair cannot establish cause.
  let pattern = null;
  let message = correct.size === 1
    ? "One root matches. Set the other factor to zero and try again."
    : item.hint;
  if (roots[0] === roots[1]) {
    pattern = "duplicate";
    message = (correct.size ? "One root matches. " : "") +
      "You entered the same value twice. Solve each factor separately.";
  } else if (roots.every(x => item.roots.includes(-x))) {
    pattern = "factor-constants";
    message = "These look like the constants in the brackets. For x + a = 0, what is x?";
  } else if (correct.size && roots.some(x => !correct.has(x) && item.roots.includes(-x) && !correct.has(-x))) {
    pattern = "one-sign-reversed";
    message = "One root matches. Check the sign when moving the other constant across the equals sign.";
  }
  const gap = correct.size ? "check-both-factors" :
    pattern === "factor-constants" ? "check-factor-signs" : "check-by-substitution";
  return { ...decision, score: correct.size, gap, pattern, message };
}
