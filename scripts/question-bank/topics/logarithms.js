const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'logarithms',
  title: 'Logarithms',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_error_map', 'src_logs_support', 'src_logs_rescue', 'src_logs_answers', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(40).forEach((index) => {
    const base = 2 + (index % 4);
    const p = 2 + index;
    const q = 1 + (index % 6);
    questions.push(makeQuestion(null, {
      subskill: 'Log law simplification',
      difficulty: index < 15 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Simplify: log_${base}(${base}^${p}) - log_${base}(${base}^${q})`,
      context: 'The question is testing law selection, not calculator work.',
      learningIntent: 'Automate quotient-law thinking so sign errors stop costing easy marks.',
      decoder: 'Subtraction between logs means division inside one log, provided the bases match.',
      whyThisPath: 'The quotient law compresses the expression and exposes the exponent relationship cleanly.',
      examinerFocus: 'Correct use of the quotient law and a correct simplified value.',
      methodPath: ['Check the bases match.', 'Use the quotient law.', 'Simplify the resulting power relationship.', 'State the final value.'],
      successChecks: ['Division is used inside, not subtraction.', 'The base stays fixed.', 'The exponent difference is correct.'],
      patternKeys: ['log_laws'],
      taskIds: ['task_log_laws'],
      expectedOutcome: { kind: 'value', value: String(p - q) }
    }));
  });

  range(35).forEach((index) => {
    const base = 2 + (index % 3);
    const shift = 1 + (index % 5);
    const solution = 3 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Single log equation',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Solve: log_${base}(x + ${shift}) = log_${base}(${solution + shift}) and justify why the inside values can be equated.`,
      context: 'Equal logs with equal bases allow a fast route, but only if the learner knows why.',
      learningIntent: 'Move from equal logs to equal arguments with confidence and domain awareness.',
      decoder: 'When two logarithms with the same base are equal, their positive arguments must be equal.',
      whyThisPath: 'Matching bases collapse the log layer and reveal a direct linear equation.',
      examinerFocus: 'Correct equation from equal arguments and a domain-valid solution.',
      methodPath: ['State the argument must stay positive.', 'Set the inside expressions equal.', 'Solve the linear equation.', 'Check the result keeps the log argument valid.'],
      successChecks: ['The base match is recognised.', 'The argument stays positive.', 'The final answer is valid in the original log.'],
      patternKeys: ['log_domain'],
      taskIds: ['task_log_domain'],
      expectedOutcome: { kind: 'root', value: String(solution) }
    }));
  });

  range(35).forEach((index) => {
    const base = 2 + (index % 4);
    const solution = 4 + index;
    const leftShift = 1 + (index % 6);
    const rightShift = 2 + (index % 5);
    const rhs = decimal(Math.log((solution + leftShift) * (solution - rightShift)) / Math.log(base), 3);
    questions.push(makeQuestion(null, {
      subskill: 'Combined logs with domain check',
      difficulty: 'exam',
      marks: 6,
      calculatorAllowed: false,
      prompt: `Solve: log_${base}(x + ${leftShift}) + log_${base}(x - ${rightShift}) = ${rhs}. State the domain before you combine the logs.`,
      context: 'This is the domain-first routine from the support material.',
      learningIntent: 'Treat domain work as a compulsory first step in log equations.',
      decoder: 'Each log argument must be positive before the product law is used.',
      whyThisPath: 'The product law gives the algebraic equation, but the domain tells you which roots are legal.',
      examinerFocus: 'Domain restrictions, product law, resulting equation, and rejection of invalid roots.',
      methodPath: ['Write the positivity conditions for each argument.', 'Combine the logs using the product law.', 'Rewrite the result as an algebraic equation.', 'Solve and reject any root that breaks the original domain.'],
      successChecks: ['Both domain conditions appear first.', 'The logs combine by multiplication.', 'Only valid roots remain.'],
      patternKeys: ['log_domain', 'log_laws'],
      taskIds: ['task_log_domain', 'task_log_laws'],
      expectedOutcome: { kind: 'root', value: String(solution) }
    }));
  });

  range(20).forEach((index) => {
    const base = 2 + (index % 5);
    const value = 11 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Change of base and interpretation',
      difficulty: 'stretch',
      marks: 4,
      calculatorAllowed: true,
      prompt: `Use change of base to evaluate log_${base}(${value}) to three decimal places. Then explain what the decimal tells you about the power of ${base} needed to make ${value}.`,
      context: 'This is a calculator-enabled interpretation question.',
      learningIntent: 'Connect decimal log values to exponent meaning.',
      decoder: 'Change of base rewrites the log into a form the calculator can read while preserving its value.',
      whyThisPath: 'The law opens the calculator route without changing the mathematics.',
      examinerFocus: 'Correct change-of-base form, correct decimal, and correct interpretation.',
      methodPath: ['Rewrite the log using one calculator base.', 'Evaluate carefully.', 'Round to three decimal places.', 'Interpret the decimal as an exponent.'],
      successChecks: ['The same calculator base is used top and bottom.', 'Rounding happens at the end.', 'The interpretation uses exponent language.'],
      taskIds: ['task_log_laws'],
      expectedOutcome: { kind: 'decimal', value: decimal(Math.log(value) / Math.log(base), 3) }
    }));
  });

  range(20).forEach((index) => {
    const base = 2 + (index % 4);
    const exponent = 2 + (index % 5);
    const target = 1 + (index % 6);
    const solution = decimal(target / exponent, 3);
    questions.push(makeQuestion(null, {
      subskill: 'Power law solve',
      difficulty: 'stretch',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Solve: log_${base}((${base}^(${exponent}x))) = ${target}. State the law that allows you to bring x into a linear equation.`,
      context: 'This tests whether you can see the power-law structure instead of treating the question as a new mystery every time.',
      learningIntent: 'Use the power law to bring the variable down into solve mode.',
      decoder: 'A variable in the exponent inside a logarithm is a signal to use the power law.',
      whyThisPath: 'The power law linearises the variable position immediately.',
      examinerFocus: 'Correct power-law step and correct linear solution.',
      methodPath: ['Identify the exponent attached to the variable.', 'Apply the power law to move it outside the log.', 'Use the fact that the log of the base to itself is one.', 'Solve the resulting linear equation.'],
      successChecks: ['The power law is named or used correctly.', 'The simplified equation is linear in x.', 'The final value is correct.'],
      patternKeys: ['log_laws'],
      taskIds: ['task_log_laws'],
      expectedOutcome: { kind: 'root', value: solution }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
