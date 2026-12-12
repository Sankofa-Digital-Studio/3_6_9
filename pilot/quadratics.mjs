export const items = [
  {
    id: "quadratics-elim15-v1",
    stage: "ELIM 15",
    prompt: "Solve x² − 5x + 6 = 0. Enter both roots.",
    roots: [2, 3],
    hint: "Find two numbers whose product is 6 and whose sum is −5. Then set each factor to zero.",
  },
  {
    id: "quadratics-elim18-v1",
    stage: "ELIM 18",
    prompt: "Solve x² + x − 12 = 0. Enter both roots.",
    roots: [-4, 3],
    hint: "A negative product means the factor constants have opposite signs. Check their sum and substitute both roots.",
  },
];

export function markRoots(item, answers) {
  if (answers.length !== item.roots.length || answers.some(value => !/^[+-]?\d+$/.test(value.trim()))) {
    return { score: null, gap: null, message: "Enter an integer in each answer field." };
  }

  const correct = new Set(answers.map(Number).filter(root => item.roots.includes(root)));
  if (correct.size === item.roots.length) {
    return { score: correct.size, gap: null, message: "Both roots are correct. Substitute them to check." };
  }

  const gap = correct.size === 1 ? "check-both-factors" : "check-factor-signs";
  const message = correct.size === 1
    ? "One root matches. Set the other factor to zero and try again."
    : item.hint;
  return { score: correct.size, gap, message };
}
