const { range, createQuestionFactory } = require('../shared');

const topic = {
  id: 'series',
  title: 'Sequences and Series',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_lesson_bank', 'src_number_patterns_task', 'src_number_patterns_lesson', 'src_sequences_lesson_arc', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const a = 3 + index;
    const d = 2 + (index % 5);
    const n = 10 + index;
    const sum = (n / 2) * (2 * a + (n - 1) * d);
    questions.push(makeQuestion(null, {
      subskill: 'Arithmetic series sum',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Find the sum of the first ${n} terms of an arithmetic sequence with first term ${a} and common difference ${d}.`,
      context: 'The examiner is checking whether you can separate sum language from term language.',
      learningIntent: 'Use the arithmetic-series sum formula fluently.',
      decoder: 'When the question asks for a sum, move to the sum formula, not the nth-term formula.',
      whyThisPath: 'The formula compresses repeated addition into one dependable method.',
      examinerFocus: 'Correct formula, correct substitution, and a correct final sum.',
      methodPath: ['Identify the first term, common difference, and number of terms.', 'Write the arithmetic sum formula.', 'Substitute carefully.', 'Simplify to the final sum.'],
      successChecks: ['The number of terms is correct.', 'The formula is for a sum.', 'The final answer is sensible.'],
      taskIds: ['task_series_ap'],
      expectedOutcome: { kind: 'sum', value: String(sum) }
    }));
  });

  range(50).forEach((index) => {
    const a = 2 + index;
    const r = 2 + (index % 4);
    const n = 6 + (index % 8);
    const sum = a * (1 - Math.pow(r, n)) / (1 - r);
    questions.push(makeQuestion(null, {
      subskill: 'Geometric series sum',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Find the sum of the first ${n} terms of a geometric sequence with first term ${a} and common ratio ${r}.`,
      context: 'This tests whether you recognise multiplicative growth inside sequence work.',
      learningIntent: 'Use the geometric-sum formula confidently.',
      decoder: 'A constant ratio points to geometric, so the geometric sum formula must be used.',
      whyThisPath: 'The ratio structure cannot be handled by an arithmetic sum formula.',
      examinerFocus: 'Correct ratio identification, correct geometric formula, and a correct final value.',
      methodPath: ['Identify the first term and common ratio.', 'Write the geometric sum formula.', 'Substitute the number of terms.', 'Simplify carefully.'],
      successChecks: ['The ratio is constant.', 'The denominator matches the chosen form of the formula.', 'The final sum is consistent with the terms.'],
      taskIds: ['task_series_gp'],
      expectedOutcome: { kind: 'sum', value: String(sum) }
    }));
  });

  range(25).forEach((index) => {
    const a = 5 + index;
    const d = 3 + (index % 6);
    const target = 14 + index;
    const answer = a + (target - 1) * d;
    questions.push(makeQuestion(null, {
      subskill: 'Arithmetic nth term',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `An arithmetic sequence has first term ${a} and common difference ${d}. Find the ${target}th term and state the nth-term rule.`,
      context: 'This bridges sequence and series work by focusing on one requested term first.',
      learningIntent: 'Use the arithmetic nth-term formula before any sum work begins.',
      decoder: 'Nth term means one position only, so choose the term formula.',
      whyThisPath: 'One direct formula is faster than extending the sequence manually.',
      examinerFocus: 'Correct rule and correct requested term.',
      methodPath: ['Identify the first term and difference.', 'Write the nth-term formula.', 'Substitute the requested term number.', 'Simplify and state the final term.'],
      successChecks: ['The nth-term formula is correct.', 'The target position is used correctly.', 'The rule produces the stated term.'],
      taskIds: ['task_series_ap'],
      expectedOutcome: { kind: 'value_and_rule', value: `${answer}; T(n) = ${d}n ${a - d >= 0 ? '+' : '-'} ${Math.abs(a - d)}` }
    }));
  });

  range(25).forEach((index) => {
    const a = 4 + index;
    const r = 2 + (index % 3);
    const target = 7 + index;
    const answer = a * Math.pow(r, target - 1);
    questions.push(makeQuestion(null, {
      subskill: 'Geometric nth term',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: false,
      prompt: `A geometric sequence has first term ${a} and common ratio ${r}. Find the ${target}th term and explain why the rule is exponential in the term position.`,
      context: 'This is calculation plus explanation: the learner must connect repeated multiplication to exponents.',
      learningIntent: 'Link the geometric term rule to exponential growth in the term number.',
      decoder: 'The same ratio is multiplied repeatedly, which is why a power appears.',
      whyThisPath: 'The nth-term formula makes repeated multiplication visible through the exponent.',
      examinerFocus: 'Correct term calculation and a concise explanation about repeated multiplication.',
      methodPath: ['Identify the first term and ratio.', 'Write the geometric nth-term formula.', 'Substitute the requested term number.', 'Explain why repeated multiplication creates the exponent.'],
      successChecks: ['The exponent is one less than the term number.', 'The ratio is constant.', 'The explanation mentions repeated multiplication.'],
      taskIds: ['task_series_gp'],
      expectedOutcome: { kind: 'value_and_reason', value: `${answer}; exponential in position because the ratio is multiplied repeatedly` }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
