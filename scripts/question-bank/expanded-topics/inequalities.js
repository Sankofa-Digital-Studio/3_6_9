const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'inequalities',
  title: 'Inequalities',
  sourceRefs: ['src_mastery_blueprint', 'src_logs_rescue', 'src_logs_answers', 'src_tasks_bank']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const a = 2 + (index % 5);
    const b = 6 + index;
    const root = decimal(b / a, 3);
    questions.push(makeQuestion(null, {
      subskill: 'Linear inequality',
      difficulty: 'foundation',
      marks: 3,
      calculatorAllowed: false,
      prompt: `Solve: ${a}x - ${b} > 0.`,
      context: 'This checks sign discipline in a linear inequality.',
      learningIntent: 'Treat the inequality sign with the same care as the algebra around it.',
      decoder: 'Solve as a linear equation, but keep the inequality sign logic in view.',
      whyThisPath: 'Linear isolation gives the boundary value directly.',
      examinerFocus: 'Correct isolation and correct interval statement.',
      methodPath: ['Move the constant term.', 'Divide by the coefficient.', 'Keep the inequality direction because the coefficient is positive.', 'State the interval.'],
      successChecks: ['The boundary value is correct.', 'The inequality direction is preserved correctly.', 'The final statement is an interval or inequality in x.'],
      expectedOutcome: { kind: 'interval', value: `x > ${root}` }
    }));
  });

  range(50).forEach((index) => {
    const r1 = -5 - index;
    const r2 = 2 + index;
    const sum = r1 + r2;
    const product = r1 * r2;
    questions.push(makeQuestion(null, {
      subskill: 'Quadratic inequality',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Solve the inequality: x^2 ${sum >= 0 ? '-' : '+'} ${Math.abs(sum)}x ${product >= 0 ? '+' : '-'} ${Math.abs(product)} <= 0.`,
      context: 'The examiner is testing interval reasoning, not just roots.',
      learningIntent: 'Use roots as boundary markers in a sign chart.',
      decoder: 'Roots are the boundaries; they are not the full answer until intervals are tested.',
      whyThisPath: 'A sign chart shows where the expression is negative or zero.',
      examinerFocus: 'Correct factorisation, correct intervals, correct endpoint inclusion.',
      methodPath: ['Factor the quadratic.', 'Find the boundary values.', 'Use a sign chart.', 'Write the interval that satisfies the inequality.'],
      successChecks: ['Both boundaries are correct.', 'Endpoint inclusion matches the sign.', 'The interval lies between the roots for a positive leading coefficient.'],
      expectedOutcome: { kind: 'interval', value: `${r1} <= x <= ${r2}` }
    }));
  });

  range(25).forEach((index) => {
    const banned = 2 + index;
    const good = 6 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Rational inequality',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Solve: (x - ${good})/(x - ${banned}) > 0. State the restricted value first.`,
      context: 'This is a sign-chart inequality with a restricted value.',
      learningIntent: 'Handle critical values and restricted values together.',
      decoder: 'Both zeros and undefined points matter in rational inequalities.',
      whyThisPath: 'A sign chart around the zero and the restriction is the safest route.',
      examinerFocus: 'Restricted value, critical values, sign chart, and correct interval set.',
      methodPath: ['State the restricted value from the denominator.', 'Find where the numerator is zero.', 'Mark both critical values on a number line.', 'Test intervals and write the valid set.'],
      successChecks: ['The restricted value is excluded.', 'The numerator zero is included only if allowed by the sign.', 'The final set respects the sign chart.'],
      expectedOutcome: { kind: 'interval', value: `x < ${banned} or x > ${good}` }
    }));
  });

  range(25).forEach((index) => {
    const a = 3 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Compound inequality',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Solve the compound inequality: -${a} < 2x + ${index} < ${a}.`,
      context: 'The structure is a double fence: the same expression must satisfy two conditions at once.',
      learningIntent: 'Solve compound inequalities by keeping all three parts connected.',
      decoder: 'Whatever you do to the middle part must be done to both outer parts.',
      whyThisPath: 'Working across all three parts keeps the interval intact.',
      examinerFocus: 'Correct three-part manipulation and correct final interval.',
      methodPath: ['Subtract the middle constant across all three parts.', 'Divide all three parts by the coefficient of x.', 'State the simplified double inequality.', 'Write the interval.'],
      successChecks: ['The same operation is applied to all three parts.', 'The interval bounds are correct.', 'The final statement is compact and valid.'],
      expectedOutcome: { kind: 'interval', value: `${decimal((-a - index) / 2, 3)} < x < ${decimal((a - index) / 2, 3)}` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
