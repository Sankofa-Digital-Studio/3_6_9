const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'calculus',
  title: 'Calculus',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const a = 2 + (index % 5);
    const b = -6 + index;
    const c = 3 + (index % 4);
    questions.push(makeQuestion(null, {
      subskill: 'Differentiate polynomial',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Differentiate f(x) = ${a}x^3 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x^2 + ${c}x - ${2 + index}.`,
      context: 'This is a rules question. The examiner is checking whether you can apply the power rule term by term.',
      learningIntent: 'Differentiate confidently without dropping coefficients or powers.',
      decoder: 'Treat each term separately and reduce the power by one after multiplying by the old power.',
      whyThisPath: 'The power rule gives a direct derivative for each polynomial term.',
      examinerFocus: 'Correct derivative of every term and a clean final expression.',
      methodPath: ['Differentiate each term separately.', 'Multiply the coefficient by the original power.', 'Reduce the power by one.', 'Simplify the final derivative.'],
      successChecks: ['Each coefficient updates correctly.', 'Each power drops by one.', 'The constant term disappears.'],
      expectedOutcome: { kind: 'expression', value: `${3 * a}x^2 ${2 * b >= 0 ? '+' : '-'} ${Math.abs(2 * b)}x + ${c}` }
    }));
  });

  range(30).forEach((index) => {
    const a = 1 + (index % 4);
    const b = -5 + index;
    const x = -3 + index;
    const gradient = 2 * a * x + b;
    questions.push(makeQuestion(null, {
      subskill: 'Gradient at a point',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `For f(x) = ${a}x^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x + ${4 + index}, find the gradient of the tangent when x = ${x}.`,
      context: 'The derivative becomes a machine for gradient. The question is checking whether you can evaluate it at a point.',
      learningIntent: 'Connect derivative and tangent gradient directly.',
      decoder: 'Differentiate first, then substitute the x-value into the derivative.',
      whyThisPath: 'The derivative function stores the gradient rule for every point on the curve.',
      examinerFocus: 'Correct derivative and correct substitution into the derivative.',
      methodPath: ['Differentiate the function.', 'Write the derivative clearly.', 'Substitute the given x-value.', 'Simplify to one gradient value.'],
      successChecks: ['The derivative is correct.', 'The x-value is substituted into the derivative, not the original function.', 'The final gradient is simplified.'],
      expectedOutcome: { kind: 'value', value: String(gradient) }
    }));
  });

  range(30).forEach((index) => {
    const a = 1 + (index % 3);
    const b = -4 + index;
    const c = 2 + (index % 6);
    const x = -2 + index;
    const y = a * x * x + b * x + c;
    const m = 2 * a * x + b;
    const intercept = y - m * x;
    questions.push(makeQuestion(null, {
      subskill: 'Equation of tangent',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Find the equation of the tangent to y = ${a}x^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x + ${c} at x = ${x}.`,
      context: 'This combines function value and derivative value in one line equation task.',
      learningIntent: 'Build the full tangent routine: point, gradient, straight-line equation.',
      decoder: 'A tangent line needs a point on the curve and the gradient at that point.',
      whyThisPath: 'Derivative gives the gradient, substitution gives the point, and straight-line form completes the tangent.',
      examinerFocus: 'Correct point, correct gradient, and correct line equation.',
      methodPath: ['Substitute x into the original function to get the point.', 'Differentiate and evaluate the gradient at that x-value.', 'Use point-slope or slope-intercept form.', 'Simplify the line equation.'],
      successChecks: ['The point lies on the curve.', 'The tangent gradient is correct.', 'The final equation uses the tangent point.'],
      expectedOutcome: { kind: 'equation', value: `y = ${m}x ${intercept >= 0 ? '+' : '-'} ${Math.abs(intercept)}` }
    }));
  });

  range(20).forEach((index) => {
    const a = 1 + (index % 3);
    const b = -8 + index;
    const x = decimal(-b / (2 * a), 3);
    const y = decimal(a * Number(x) * Number(x) + b * Number(x) + (3 + index), 3);
    questions.push(makeQuestion(null, {
      subskill: 'Turning point',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: true,
      prompt: `Find the turning point of f(x) = ${a}x^2 ${b >= 0 ? '+' : '-'} ${Math.abs(b)}x + ${3 + index}. Then state whether it is a minimum or maximum.`,
      context: 'This is a structure question: derivative zero locates the turning point and the coefficient tells the curve direction.',
      learningIntent: 'Use derivative zero and curve shape to classify stationary points.',
      decoder: 'Turning points occur where the derivative is zero.',
      whyThisPath: 'Solving derivative equals zero isolates the stationary x-value directly.',
      examinerFocus: 'Correct stationary x-value, correct function value, and correct classification.',
      methodPath: ['Differentiate the function.', 'Set the derivative equal to zero.', 'Solve for the x-coordinate.', 'Substitute back and classify using the curve shape.'],
      successChecks: ['The derivative is linear.', 'The turning point uses the original function for y.', 'The classification matches the sign of the quadratic coefficient.'],
      expectedOutcome: { kind: 'point_and_classification', value: `(${x}, ${y}), ${a > 0 ? 'minimum' : 'maximum'}` }
    }));
  });

  range(20).forEach((index) => {
    const a = 2 + (index % 4);
    const h = 1 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Rate of change interpretation',
      difficulty: 'stretch',
      marks: 4,
      calculatorAllowed: false,
      prompt: `For f(x) = ${a}x^2 - ${2 * h}x + ${h * h}, explain where the graph is increasing and decreasing, and justify your answer using f'(x).`,
      context: 'The examiner is testing whether you can interpret derivative sign, not just calculate it.',
      learningIntent: 'Link the sign of the derivative to increasing and decreasing intervals.',
      decoder: 'Positive derivative means increasing; negative derivative means decreasing.',
      whyThisPath: 'The derivative sign tells the behaviour of the original graph on each interval.',
      examinerFocus: 'Correct stationary point and correct interval reasoning.',
      methodPath: ['Differentiate the function.', 'Find where the derivative equals zero.', 'Use the sign of the derivative on either side.', 'State the increasing and decreasing intervals.'],
      successChecks: ['The critical value is correct.', 'The interval statements match the derivative sign.', 'The explanation mentions derivative sign.'],
      expectedOutcome: { kind: 'intervals', value: `decreasing before x = ${decimal(h / a, 3)}, increasing after x = ${decimal(h / a, 3)}` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
