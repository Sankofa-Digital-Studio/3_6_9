const { range, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'exponentials',
  title: 'Exponentials',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_error_map', 'src_logs_rescue', 'src_logs_answers', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(45).forEach((index) => {
    const base = 2 + (index % 4);
    const a = 1 + (index % 5);
    const solution = index - 5;
    const constant = 2 + index;
    const rightExponent = a * solution + constant;
    questions.push(makeQuestion(null, {
      subskill: 'Same base equation',
      difficulty: index < 18 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Solve: ${base}^(${a}x + ${constant}) = ${base}^${rightExponent}. Explain why the exponents can be equated.`,
      context: 'The real test is same-base recognition, not hard algebra.',
      learningIntent: 'Collapse same-base exponentials into linear equations quickly.',
      decoder: 'If the bases match and are valid, the exponents must match.',
      whyThisPath: 'Matching bases removes the exponential surface and reveals the simpler equation underneath.',
      examinerFocus: 'Correct same-base recognition and one valid solution.',
      methodPath: ['Check the bases match.', 'Equate the exponents.', 'Solve the linear equation.', 'Check that the result reproduces the right exponent.'],
      successChecks: ['Only exponents are equated.', 'The linear algebra is correct.', 'The final value is consistent.'],
      patternKeys: ['exp_same_base'],
      taskIds: ['task_exponentials_same_base'],
      expectedOutcome: { kind: 'root', value: String(solution) }
    }));
  });

  range(35).forEach((index) => {
    const leftBase = 2 + (index % 4);
    const rightValue = 18 + index * 2;
    questions.push(makeQuestion(null, {
      subskill: 'Take logs to solve',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: true,
      prompt: `Solve for x: ${leftBase}^x = ${rightValue}. Give your answer to three decimal places and name the law used after taking logs.`,
      context: 'This is the standard moment when a learner must choose logs instead of guessing at impossible base matching.',
      learningIntent: 'Use logs deliberately when same-base rewriting is not available.',
      decoder: 'Taking logs unlocks the exponent by letting the power law bring x down.',
      whyThisPath: 'Logs linearise the exponent and create a solvable division step.',
      examinerFocus: 'Logs on both sides, power law, and correct final decimal.',
      methodPath: ['Apply a log to both sides.', 'Use the power law to move x in front.', 'Divide by the log of the base.', 'Round only at the end.'],
      successChecks: ['The same log base is used on both sides.', 'The power law is applied correctly.', 'The decimal is rounded at the end.'],
      patternKeys: ['exp_log_take'],
      taskIds: ['task_exponentials_take_logs'],
      expectedOutcome: { kind: 'decimal', value: decimal(Math.log(rightValue) / Math.log(leftBase), 3) }
    }));
  });

  range(30).forEach((index) => {
    const start = 5 + index;
    const rate = 5 + (index % 7);
    const years = 2 + (index % 5);
    const factor = 1 + rate / 100;
    questions.push(makeQuestion(null, {
      subskill: 'Growth model interpretation',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: true,
      prompt: `A quantity starts at ${start} and grows by ${rate}% each year. Write the exponential model and calculate the value after ${years} years.`,
      context: 'This tests the link between percentage growth language and exponential modelling.',
      learningIntent: 'Translate repeated percentage increase into a growth factor model.',
      decoder: 'Repeated percentage growth means multiplying by the same growth factor again and again.',
      whyThisPath: 'The model keeps the structure visible and prevents confusion with linear growth.',
      examinerFocus: 'Correct factor, correct model, and correct substituted value.',
      methodPath: ['Convert the percentage into a growth factor.', 'Write the exponential model.', 'Use the number of years as the exponent.', 'Evaluate the result.'],
      successChecks: ['The growth factor is greater than one.', 'The exponent matches the number of years.', 'The result exceeds the starting amount.'],
      taskIds: ['task_exponentials_same_base'],
      expectedOutcome: { kind: 'model_and_value', value: `${start}(${decimal(factor, 2)})^t; after ${years} years: ${decimal(start * Math.pow(factor, years), 3)}` }
    }));
  });

  range(20).forEach((index) => {
    const base = 2 + (index % 4);
    const shift = 1 + index;
    questions.push(makeQuestion(null, {
      subskill: 'Exponential graph interpretation',
      difficulty: 'stretch',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Explain how the graph of y = ${base}^x changes when it becomes y = ${base}^(x - ${shift}). State the direction of the shift and one feature that does not change.`,
      context: 'This tests conceptual control over exponential graphs.',
      learningIntent: 'Read horizontal changes inside the exponent without guessing the sign.',
      decoder: 'Inside the exponent controls horizontal movement.',
      whyThisPath: 'Naming the movement first builds graph confidence before any sketch.',
      examinerFocus: 'Correct shift direction and one preserved graph feature.',
      methodPath: ['Read the inside sign carefully.', 'State the horizontal shift.', 'Name a feature that remains unchanged.', 'Summarise the new graph.'],
      successChecks: ['The shift direction is correct.', 'A preserved feature is named.', 'The statement refers to the original graph.'],
      expectedOutcome: { kind: 'description', value: `shift right ${shift}; asymptote y = 0 remains` }
    }));
  });

  range(20).forEach((index) => {
    const start = 80 + index * 7;
    const decay = 6 + (index % 6);
    const periods = 2 + (index % 4);
    const factor = 1 - decay / 100;
    questions.push(makeQuestion(null, {
      subskill: 'Decay model interpretation',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: true,
      prompt: `A substance starts at ${start} grams and decays by ${decay}% each hour. Write the exponential decay model and find the mass after ${periods} hours.`,
      context: 'This is the decay counterpart to exponential growth.',
      learningIntent: 'Model repeated percentage decrease with a decay factor below one.',
      decoder: 'Decay means multiply by one minus the rate each period.',
      whyThisPath: 'A factor below one preserves the repeated-percentage structure of loss.',
      examinerFocus: 'Correct decay factor, correct model, and correct final value.',
      methodPath: ['Convert the percentage decrease into a decay factor.', 'Write the exponential decay model.', 'Use the number of hours as the exponent.', 'Evaluate and state the remaining mass.'],
      successChecks: ['The factor is less than one.', 'The result is below the starting amount.', 'The exponent matches the number of periods.'],
      taskIds: ['task_exponentials_take_logs'],
      expectedOutcome: { kind: 'model_and_value', value: `${start}(${decimal(factor, 2)})^t; after ${periods} hours: ${decimal(start * Math.pow(factor, periods), 3)}` }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
