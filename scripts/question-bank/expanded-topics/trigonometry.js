const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'trigonometry',
  title: 'Trigonometry',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];
  const exactAngles = [0, 30, 45, 60, 90, 120, 135, 150, 180, 210, 225, 240, 270, 300, 315, 330];
  const trigFns = ['sin', 'cos', 'tan'];

  range(40).forEach((index) => {
    const angle = exactAngles[index % exactAngles.length];
    const trigFn = trigFns[Math.floor(index / exactAngles.length)];
    questions.push(makeQuestion(null, {
      subskill: 'Exact trig values',
      difficulty: index < 15 ? 'foundation' : 'baseline',
      marks: 3,
      calculatorAllowed: false,
      prompt: `Determine the exact value of ${trigFn}(${angle}°) and state the quadrant reason for its sign or validity.`,
      context: 'This is exact-value fluency plus sign awareness.',
      learningIntent: 'Tie reference-angle knowledge to quadrant sign control.',
      decoder: 'Use the reference angle, then decide the sign or validity from the quadrant and function.',
      whyThisPath: 'Reference-angle reasoning is faster and safer than memorising every angle separately.',
      examinerFocus: 'Correct exact value and correct sign or validity justification.',
      methodPath: ['Find the reference angle.', 'Identify the quadrant.', 'Assign the sign or check whether the ratio is defined there.', 'State the exact value.'],
      successChecks: ['The reference angle is correct.', 'The sign or validity matches the quadrant.', 'The exact value is simplified.'],
      expectedOutcome: { kind: 'statement', value: `exact ${trigFn} value with correct quadrant reasoning for ${angle}°` }
    }));
  });

  range(40).forEach((index) => {
    const angle = 15 + index * 2;
    questions.push(makeQuestion(null, {
      subskill: 'Trig equation in interval',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Solve for 0° <= x <= 360°: sin(x) = sin(${angle}°).`,
      context: 'The examiner is checking whether you can generate all interval solutions, not just one.',
      learningIntent: 'Use CAST reasoning and symmetry to find all solutions in the interval.',
      decoder: 'Sine shares a reference angle in two quadrants inside one full cycle.',
      whyThisPath: 'Reference-angle plus quadrant logic gives every solution in the interval.',
      examinerFocus: 'Reference angle, correct quadrants, and all interval solutions.',
      methodPath: ['Identify the reference angle.', 'Use the sine quadrants.', 'Write both solutions in the interval.', 'Check they lie between zero and three-sixty degrees.'],
      successChecks: ['Both valid solutions are present.', 'No extra invalid angles are listed.', 'The interval is respected.'],
      expectedOutcome: { kind: 'statement', value: `two sine solutions in [0°, 360°] with reference angle ${angle}°` }
    }));
  });

  range(35).forEach((index) => {
    const base = 30 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Identity simplification',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Simplify the expression (1 - cos^2(${base}°))/sin(${base}°) and name the identity used first.`,
      context: 'Identity work rewards structure before substitution.',
      learningIntent: 'Use a named identity before simplifying ratios.',
      decoder: 'Recognise 1 - cos^2(theta) as a direct identity trigger.',
      whyThisPath: 'The Pythagorean identity reduces the expression before any cancellation.',
      examinerFocus: 'Correct identity, safe simplification, and a correct final result.',
      methodPath: ['State the identity.', 'Substitute the identity.', 'Simplify the resulting expression.', 'State the final result.'],
      successChecks: ['The first identity is correct.', 'Simplification is valid.', 'The final result is in simplest trig form.'],
      expectedOutcome: { kind: 'statement', value: 'sin(theta) after identity substitution and simplification' }
    }));
  });

  range(35).forEach((index) => {
    const amplitude = 1 + (index % 5);
    const period = 90 + index * 5;
    questions.push(makeQuestion(null, {
      subskill: 'Trig graph interpretation',
      difficulty: 'stretch',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Describe the graph of y = ${amplitude}sin((360/${period})x). State the amplitude and period.`,
      context: 'This is graph-language fluency for trig functions.',
      learningIntent: 'Read amplitude and period directly from the equation.',
      decoder: 'The coefficient outside affects amplitude; the coefficient on x controls period.',
      whyThisPath: 'The graph features are encoded directly in the transformed function.',
      examinerFocus: 'Correct amplitude and correct period.',
      methodPath: ['Read the outside coefficient.', 'Use the x-coefficient to determine period.', 'State both features clearly.', 'Keep units in degrees if the graph is in degrees.'],
      successChecks: ['Amplitude is positive magnitude.', 'Period is computed correctly.', 'The answer names both features.'],
      expectedOutcome: { kind: 'features', value: `amplitude ${amplitude}, period ${period}°` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
