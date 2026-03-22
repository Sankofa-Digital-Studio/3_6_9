const { range, createQuestionFactory } = require('../shared');

const topic = {
  id: 'inverses',
  title: 'Inverse Functions',
  sourceRefs: ['src_mastery_blueprint', 'src_lesson_bank', 'src_functions_support', 'src_functions_support_v2']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const a = 2 + (index % 6);
    const b = -10 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Linear inverse',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Find f^(-1)(x) if f(x) = ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)}.`,
      context: 'Inverse work reverses a function machine.',
      learningIntent: 'Use swap-and-solve reliably for linear inverses.',
      decoder: 'Inverse means swap input and output before rearranging.',
      whyThisPath: 'The swap encodes the meaning of inverse before the algebra starts.',
      examinerFocus: 'Correct swap and correct rearrangement.',
      methodPath: ['Write y = f(x).', 'Swap x and y.', 'Solve for y.', 'Write the inverse function.'],
      successChecks: ['The swap happens before solving.', 'The full bracket is divided by the coefficient.', 'The final answer is in inverse notation.'],
      expectedOutcome: { kind: 'expression', value: `(x ${b >= 0 ? '-' : '+'} ${Math.abs(b)})/${a}` }
    }));
  });

  range(35).forEach((index) => {
    const h = 1 + index;
    const k = -6 + (index % 9);
    questions.push(makeQuestion(null, {
      subskill: 'Inverse from completed square style form',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `Given f(x) = (x - ${h})^2 ${k >= 0 ? '+' : '-'} ${Math.abs(k)} with domain x >= ${h}, find the inverse relation and state why the domain restriction is needed.`,
      context: 'For non-linear inverses, the domain restriction is the control point.',
      learningIntent: 'See why inverse functions need one-to-one behaviour.',
      decoder: 'A parabola needs a restricted domain before it can have an inverse function.',
      whyThisPath: 'Restricting the domain removes the repeated y-values that break inverses.',
      examinerFocus: 'Correct inverse relation and correct reason for the restriction.',
      methodPath: ['Write y in function form.', 'Swap x and y.', 'Solve for y using the chosen branch.', 'State the reason for the domain restriction.'],
      successChecks: ['The positive square-root branch matches the domain.', 'The restriction is linked to one-to-one behaviour.', 'The inverse relation is consistent with the branch.'],
      expectedOutcome: { kind: 'expression_and_reason', value: `${h} + sqrt(x ${k >= 0 ? '-' : '+'} ${Math.abs(k)}); restriction makes the function one-to-one` }
    }));
  });

  range(35).forEach((index) => {
    const a = 2 + (index % 5);
    const b = -7 + index;
    const x = 3 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Composition with inverse',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `If f(x) = ${a}x ${b >= 0 ? '+' : '-'} ${Math.abs(b)}, evaluate f(f^(-1)(${x})). Then explain what this result shows about inverse functions.`,
      context: 'This is the identity check that proves inverse understanding.',
      learningIntent: 'Connect inverse notation to the idea of undoing a machine.',
      decoder: 'A function followed by its inverse should return the original input.',
      whyThisPath: 'Composition is the cleanest way to test whether two rules really reverse each other.',
      examinerFocus: 'Correct composition result and correct interpretation.',
      methodPath: ['Find the inverse rule.', 'Substitute the chosen value into the inverse.', 'Apply the original function to that output.', 'Interpret the result.'],
      successChecks: ['The final value returns to the original input.', 'The inverse rule is correct.', 'The explanation uses undo language.'],
      expectedOutcome: { kind: 'value_and_reason', value: `${x}; inverse functions undo each other` }
    }));
  });

  range(30).forEach((index) => {
    const h = 2 + index;
    const k = -4 + (index % 8);
    questions.push(makeQuestion(null, {
      subskill: 'Inverse graph interpretation',
      difficulty: 'stretch',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Explain how the graph of y = 1/(x - ${h}) ${k >= 0 ? '+' : '-'} ${Math.abs(k)} is related to the graph of its inverse. State one feature that is reflected and one feature that stays structurally linked.`,
      context: 'This checks whether you understand inverse graphs as reflections.',
      learningIntent: 'Link inverse functions to reflection in the line y = x.',
      decoder: 'Inverse graphs reflect across the line y = x.',
      whyThisPath: 'Reflection explains why coordinates swap between a function and its inverse.',
      examinerFocus: 'Correct reflection statement and a feature comparison.',
      methodPath: ['State the reflection line.', 'Explain that coordinates swap.', 'Name a feature that reflects, such as intercepts or asymptote roles.', 'State one structural link that remains.'],
      successChecks: ['The line y = x is named.', 'Coordinate swapping is mentioned.', 'A valid feature comparison is stated.'],
      expectedOutcome: { kind: 'description', value: 'reflection in y = x; x- and y-roles swap between inverse graphs' }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
