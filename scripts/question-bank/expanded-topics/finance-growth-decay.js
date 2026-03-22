const { range, money, decimal, createQuestionFactory } = require('../shared');

const topic = {
  id: 'finance_growth_decay',
  title: 'Finance (Growth and Decay)',
  sourceRefs: ['src_tasks_bank', 'src_lesson_bank', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const principal = 4000 + index * 250;
    const rate = 6 + (index % 7);
    const years = 2 + (index % 5);
    const amount = principal * Math.pow(1 + rate / 100, years);
    questions.push(makeQuestion(null, {
      subskill: 'Compound growth',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: true,
      prompt: `${money(principal)} is invested at ${rate}% per annum compounded annually for ${years} years. Find the accumulated amount and name the growth factor.`,
      context: 'This is the core exponential-growth finance pattern.',
      learningIntent: 'Read compound growth as repeated multiplication by a fixed factor.',
      decoder: 'Compounded annually means the same growth factor is applied once per year.',
      whyThisPath: 'The compound formula models growth on the new balance each year.',
      examinerFocus: 'Correct factor, correct exponent, and correct final amount.',
      methodPath: ['Convert the rate into a growth factor.', 'Write the compound formula.', 'Use the number of years as the exponent.', 'Evaluate and round the amount.'],
      successChecks: ['The factor is greater than one.', 'The exponent matches the term.', 'The final amount exceeds the principal.'],
      expectedOutcome: { kind: 'amount_and_factor', value: `${money(amount)}; factor ${decimal(1 + rate / 100, 2)}` }
    }));
  });

  range(50).forEach((index) => {
    const price = 60000 + index * 3200;
    const rate = 8 + (index % 6);
    const years = 1 + (index % 5);
    const value = price * Math.pow(1 - rate / 100, years);
    questions.push(makeQuestion(null, {
      subskill: 'Depreciation',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: true,
      prompt: `A car costs ${money(price)} and depreciates at ${rate}% per year on a reducing-balance basis. Find its value after ${years} years and state the decay factor.`,
      context: 'This is the decay counterpart to compound growth.',
      learningIntent: 'Model reducing-balance depreciation with a factor below one.',
      decoder: 'Depreciation means multiply by one minus the rate each year.',
      whyThisPath: 'A decay factor below one tracks repeated percentage decrease on the current value.',
      examinerFocus: 'Correct decay factor and correct final value.',
      methodPath: ['Convert the rate into a decay factor.', 'Write the reducing-balance model.', 'Use the number of years as the exponent.', 'Evaluate and round the result.'],
      successChecks: ['The factor is less than one.', 'The value decreases from the original.', 'The exponent matches the years.'],
      expectedOutcome: { kind: 'amount_and_factor', value: `${money(value)}; factor ${decimal(1 - rate / 100, 2)}` }
    }));
  });

  range(25).forEach((index) => {
    const price = 2400 + index * 180;
    const rate = 5 + (index % 6);
    const years = 2 + (index % 4);
    const future = price * Math.pow(1 + rate / 100, years);
    questions.push(makeQuestion(null, {
      subskill: 'Inflation',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: true,
      prompt: `A textbook costs ${money(price)} now. If inflation is ${rate}% per year, estimate the price after ${years} years and explain why inflation is exponential.`,
      context: 'Inflation is repeated percentage growth in a context students recognise.',
      learningIntent: 'Link inflation language to an exponential model.',
      decoder: 'Inflation applies the percentage to the new price each year.',
      whyThisPath: 'Repeated percentage increase creates exponential growth, not linear addition.',
      examinerFocus: 'Correct future value and a correct reason.',
      methodPath: ['Write the growth factor.', 'Use the inflation model.', 'Evaluate the future value.', 'Explain repeated percentage growth on the updated amount.'],
      successChecks: ['The factor is above one.', 'The final price exceeds the current price.', 'The explanation mentions the updated price each year.'],
      expectedOutcome: { kind: 'amount_and_reason', value: `${money(future)}; exponential because each year grows from the new price` }
    }));
  });

  range(25).forEach((index) => {
    const principal = 5000 + index * 220;
    const rate = 7 + (index % 5);
    const target = principal * (1.5 + index / 40);
    const years = decimal(Math.log(target / principal) / Math.log(1 + rate / 100), 3);
    questions.push(makeQuestion(null, {
      subskill: 'Solve for time in growth model',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: true,
      prompt: `${money(principal)} is invested at ${rate}% per annum compounded annually. How long will it take to reach ${money(target)}? Give your answer to three decimal places in years.`,
      context: 'This is finance plus exponential solving.',
      learningIntent: 'Use logs when the unknown sits in the exponent of a finance model.',
      decoder: 'When time is the exponent, logs unlock the model.',
      whyThisPath: 'Logs convert exponential time into a solvable ratio.',
      examinerFocus: 'Correct model setup and correct solution for time.',
      methodPath: ['Write the compound growth equation.', 'Isolate the exponential term.', 'Apply logs to both sides.', 'Solve for time and round.'],
      successChecks: ['The model uses the correct principal and target.', 'Logs are applied after isolating the exponential term.', 'The time is positive and reasonable.'],
      expectedOutcome: { kind: 'time', value: `${years} years` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
