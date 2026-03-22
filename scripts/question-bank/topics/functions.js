const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'functions',
  title: 'Functions and Transformations',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_error_map', 'src_functions_support', 'src_functions_support_v2', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(30).forEach((index) => {
    const a = 2 + (index % 5);
    const b = -10 + index;
    const x = index - 6;
    const shift = 1 + index;
    const output = a * (x * x + shift) + b;
    questions.push(makeQuestion(null, {
      subskill: 'Composition evaluation',
      difficulty: index < 12 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Given f(x) = ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)} and g(x) = x^2 + ${shift}, find f(g(${x})).`,
      context: 'The structure looks layered, but the core decision is order: finish the inside machine before applying the outside machine.',
      learningIntent: 'Build automatic inside-first reading for composite functions.',
      decoder: 'Composition means output of the inner function becomes input of the outer function.',
      whyThisPath: 'Respecting bracket order turns a scary expression into two calm steps.',
      examinerFocus: 'Correct inside-first substitution and one final value.',
      methodPath: ['Compute the inner function completely.', 'Use that output as the input of the outer function.', 'Simplify without skipping a substitution line.', 'State the final value.'],
      successChecks: ['The inner function is finished before substitution.', 'The outer function receives the full inner output.', 'The final value is sensible.'],
      patternKeys: ['function_composition_order'],
      taskIds: ['task_function_composition'],
      expectedOutcome: { kind: 'value', value: String(output) }
    }));
  });

  range(25).forEach((index) => {
    const a = 2 + (index % 5);
    const b = -8 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Inverse function',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Find f^(-1)(x) if f(x) = ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)}. Then state one reason why the inverse process starts with a swap.`,
      context: 'This is concept plus algebra. The inverse is the function that reverses the original machine.',
      learningIntent: 'Use swap-and-solve as a dependable inverse routine.',
      decoder: 'The inverse reverses input and output, which is why x and y swap before rearranging.',
      whyThisPath: 'The swap encodes the definition of inverse before any algebra starts.',
      examinerFocus: 'Correct swap, correct rearrangement, and correct inverse notation.',
      methodPath: ['Write y = f(x).', 'Swap x and y to reverse input and output.', 'Solve for y.', 'Rename the final y expression as the inverse.'],
      successChecks: ['The swap happens first.', 'The division applies to the whole bracket.', 'The final answer is written as an inverse function.'],
      taskIds: ['task_function_composition'],
      expectedOutcome: { kind: 'expression', value: `(x ${b >= 0 ? '-' : '+'} ${Math.abs(b)})/${a}` }
    }));
  });

  range(25).forEach((index) => {
    const h = 1 + index;
    const k = -12 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Graph transformation description',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Describe the transformation from y = x^2 to y = (x - ${h})^2 ${k >= 0 ? '+' : '-'} ${Math.abs(k)}. State the new turning point as well.`,
      context: 'The graph story must be read from the algebra. The signs are the real test here.',
      learningIntent: 'Separate horizontal and vertical shifts without mixing their sign rules.',
      decoder: 'Inside the bracket controls horizontal movement; outside the bracket controls vertical movement.',
      whyThisPath: 'Reading the inside and outside separately prevents sign confusion.',
      examinerFocus: 'Correct directions, correct distances, and correct turning point.',
      methodPath: ['Read the inside bracket for horizontal shift.', 'Read the outside value for vertical shift.', 'State the direction of each movement.', 'Write the turning point from the two shifts.'],
      successChecks: ['Horizontal sign is reversed correctly.', 'Vertical sign is read normally.', 'The turning point matches the stated movement.'],
      expectedOutcome: { kind: 'description', value: `shift right ${h}, shift ${k >= 0 ? 'up' : 'down'} ${Math.abs(k)}, turning point (${h}, ${k})` }
    }));
  });

  range(20).forEach((index) => {
    const a = 2 + (index % 4);
    const c = -18 + index;
    const xIntercept = decimal(-c / a, 2);
    questions.push(makeQuestion(null, {
      subskill: 'Intercept interpretation',
      difficulty: 'foundation',
      marks: 3,
      calculatorAllowed: false,
      prompt: `For the line y = ${a}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)}, state the x-intercept and y-intercept, then explain what the gradient says about the graph.`,
      context: 'This is a graph-reading question in equation form.',
      learningIntent: 'Translate algebraic coefficients into graph features.',
      decoder: 'The y-intercept comes from x equals zero; the x-intercept comes from y equals zero.',
      whyThisPath: 'Reading features directly from the equation is faster than sketching first.',
      examinerFocus: 'Correct intercepts and correct explanation of the gradient.',
      methodPath: ['Set x to zero.', 'Set y to zero.', 'Solve for the missing variable.', 'Interpret the sign and size of the gradient.'],
      successChecks: ['Both intercepts are written as coordinates.', 'The x-intercept solves y = 0 correctly.', 'The gradient interpretation matches the coefficient.'],
      expectedOutcome: { kind: 'intercepts', value: `(${xIntercept}, 0) and (0, ${c}); graph rises by ${a} for each unit right` }
    }));
  });

  range(25).forEach((index) => {
    const m = 2 + (index % 5);
    const b = -4 + index;
    const x1 = -10 + index;
    const x2 = x1 + 5 + (index % 4);
    questions.push(makeQuestion(null, {
      subskill: 'Average gradient reasoning',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: false,
      prompt: `For f(x) = ${m}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)}, calculate the average gradient between x = ${x1} and x = ${x2}, then explain what the result says about linear functions.`,
      context: 'The examiner is checking conceptual understanding of constant rate of change.',
      learningIntent: 'See average gradient as evidence for linear behaviour.',
      decoder: 'Average gradient compares change in output to change in input across an interval.',
      whyThisPath: 'A linear function keeps the same rate of change on every interval, so this calculation becomes a structure check.',
      examinerFocus: 'Correct substitution and a correct statement about constant rate of change.',
      methodPath: ['Calculate the output at both x-values.', 'Find the vertical change.', 'Find the horizontal change.', 'Divide and interpret the result.'],
      successChecks: ['Both outputs are correct.', 'The denominator is the difference between x-values.', 'The conclusion mentions constant rate of change.'],
      expectedOutcome: { kind: 'value_and_reason', value: `gradient ${m}; linear functions keep a constant rate of change` }
    }));
  });

  range(25).forEach((index) => {
    const shift = 2 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Domain restriction',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: false,
      prompt: `State the domain of h(x) = 1/(x - ${shift}). Then explain why x = ${shift} is not allowed.`,
      context: 'This is a domain-as-meaning question, not just a notation exercise.',
      learningIntent: 'Link restricted values to the reason division by zero is impossible.',
      decoder: 'A rational function is undefined exactly where the denominator becomes zero.',
      whyThisPath: 'Testing the denominator gives the blocked input immediately and explains the restriction logically.',
      examinerFocus: 'Correct domain statement and a reason tied to the denominator.',
      methodPath: ['Read the denominator.', 'Set the denominator equal to zero to find the blocked value.', 'Write the domain using all real numbers except that value.', 'State that the excluded value causes division by zero.'],
      successChecks: ['The blocked value is correct.', 'The domain excludes only that value.', 'The reason mentions division by zero.'],
      expectedOutcome: { kind: 'domain', value: `x != ${shift}` }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
