const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'functions_graphs',
  title: 'Functions (Graphs)',
  sourceRefs: ['src_mastery_blueprint', 'src_functions_support', 'src_functions_support_v2', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(40).forEach((index) => {
    const a = 1 + (index % 3);
    const h = 1 + index;
    const k = -8 + (index % 10);
    questions.push(makeQuestion(null, {
      subskill: 'Parabola features',
      difficulty: 'foundation',
      marks: 4,
      calculatorAllowed: false,
      prompt: `For y = ${a}(x - ${h})^2 ${k >= 0 ? '+' : '-'} ${Math.abs(k)}, state the turning point and whether the parabola opens up or down.`,
      context: 'This is a graph-reading question from completed square form.',
      learningIntent: 'Read graph features directly from the equation.',
      decoder: 'Completed square form shows the turning point immediately.',
      whyThisPath: 'The equation already stores the turning point and direction.',
      examinerFocus: 'Correct turning point and correct opening direction.',
      methodPath: ['Read the horizontal shift.', 'Read the vertical shift.', 'Combine them into the turning point.', 'Use the sign of the coefficient to state the opening.'],
      successChecks: ['The turning point is correct.', 'The opening matches the sign of the coefficient.', 'The statement is in graph language.'],
      expectedOutcome: { kind: 'features', value: `turning point (${h}, ${k}); opens ${a > 0 ? 'up' : 'down'}` }
    }));
  });

  range(35).forEach((index) => {
    const h = 2 + index;
    const k = -6 + (index % 9);
    questions.push(makeQuestion(null, {
      subskill: 'Hyperbola features',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `For y = 1/(x - ${h}) ${k >= 0 ? '+' : '-'} ${Math.abs(k)}, state the vertical asymptote, horizontal asymptote, and domain.`,
      context: 'This is structure reading for hyperbolas.',
      learningIntent: 'Identify asymptotes and domain directly from a transformed hyperbola.',
      decoder: 'The denominator shift sets the vertical asymptote; the outside shift sets the horizontal asymptote.',
      whyThisPath: 'Transformation form exposes the asymptotes faster than sketching from scratch.',
      examinerFocus: 'Correct asymptotes and domain statement.',
      methodPath: ['Read the denominator shift.', 'Read the outside vertical shift.', 'State the vertical and horizontal asymptotes.', 'Write the domain from the blocked x-value.'],
      successChecks: ['The vertical asymptote matches the denominator zero.', 'The horizontal asymptote matches the outside shift.', 'The domain excludes the vertical asymptote value.'],
      expectedOutcome: { kind: 'features', value: `vertical asymptote x = ${h}, horizontal asymptote y = ${k}, domain x != ${h}` }
    }));
  });

  range(35).forEach((index) => {
    const base = 2 + (index % 4);
    const shift = 1 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Exponential graph reading',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Describe the graph of y = ${base}^(x - ${shift}). State the horizontal shift, y-intercept expression, and horizontal asymptote.`,
      context: 'The examiner wants graph features, not full plotting.',
      learningIntent: 'Read exponential graph movement and fixed features from the equation.',
      decoder: 'Inside the exponent shifts the graph horizontally, but the asymptote remains y = 0.',
      whyThisPath: 'The transformed equation carries the shift and asymptote structure directly.',
      examinerFocus: 'Correct shift, sensible y-intercept, and correct asymptote.',
      methodPath: ['Read the horizontal shift.', 'Set x = 0 for the y-intercept expression.', 'Recall the asymptote for the transformed exponential.', 'State all features clearly.'],
      successChecks: ['The shift is correct.', 'The y-intercept uses x = 0 correctly.', 'The asymptote stays y = 0.'],
      expectedOutcome: { kind: 'features', value: `shift right ${shift}; y-intercept ${base}^(-${shift}); asymptote y = 0` }
    }));
  });

  range(40).forEach((index) => {
    const m = 2 + (index % 5);
    const c = -12 + index;
    const xInt = decimal(-c / m, 3);
    questions.push(makeQuestion(null, {
      subskill: 'Straight-line graph interpretation',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: false,
      prompt: `For the line y = ${m}x ${c >= 0 ? '+' : '-'} ${Math.abs(c)}, state the gradient, x-intercept, y-intercept, and whether the graph increases or decreases.`,
      context: 'This is the basic graph-language fluency needed across functions.',
      learningIntent: 'Read line features directly and connect them to behaviour.',
      decoder: 'The coefficient of x is the gradient, and the constant is the y-intercept.',
      whyThisPath: 'Equation form gives graph features directly if each part is read in the right order.',
      examinerFocus: 'Correct gradient, correct intercepts, and correct behaviour statement.',
      methodPath: ['Read the gradient from the coefficient of x.', 'Read the y-intercept from the constant term.', 'Solve y = 0 for the x-intercept.', 'Use the sign of the gradient to state the behaviour.'],
      successChecks: ['The gradient is correct.', 'Both intercepts are coordinates.', 'The behaviour matches the sign of the gradient.'],
      expectedOutcome: { kind: 'features', value: `gradient ${m}, x-intercept (${xInt}, 0), y-intercept (0, ${c}), increasing` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
