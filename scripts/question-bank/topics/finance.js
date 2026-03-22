const { range, money, decimal, percent, createQuestionFactory } = require('../shared');

const topic = {
  id: 'finance',
  title: 'Finance, Growth, and Depreciation',
  sourceRefs: ['src_tasks_bank', 'src_lesson_bank', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(40).forEach((index) => {
    const principal = 3000 + index * 250;
    const rate = 6 + (index % 7);
    const years = 2 + (index % 4);
    const amount = principal * (1 + (rate / 100) * years);
    questions.push(makeQuestion(questions.length, {
      subskill: 'Simple interest',
      difficulty: index < 15 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: true,
      prompt: `${money(principal)} is invested at ${rate}% per annum simple interest for ${years} years. Calculate the accumulated amount.`,
      context: 'This is the clean place to separate linear growth from compound growth.',
      learningIntent: 'Recognise simple interest as one fixed rate applied to the original principal only.',
      decoder: 'Simple interest grows in equal yearly chunks because the interest is always calculated from the original amount.',
      whyThisPath: 'The simple-interest model keeps the principal fixed, so the linear formula is the correct path.',
      examinerFocus: 'Correct formula choice, clear substitution, and sensible money rounding.',
      methodPath: ['Identify the principal, rate, and time.', 'Use the simple-interest accumulation formula.', 'Substitute carefully with the rate as a decimal or percentage form used consistently.', 'Round to cents at the end.'],
      successChecks: ['The principal does not change inside the formula.', 'The time is in years.', 'The final amount is greater than the principal.'],
      taskIds: ['task_finance_simple'],
      expectedOutcome: { kind: 'amount', value: money(amount) }
    }));
  });

  range(50).forEach((index) => {
    const principal = 5000 + index * 300;
    const rate = 7 + (index % 6);
    const years = 2 + (index % 5);
    const amount = principal * Math.pow(1 + rate / 100, years);
    questions.push(makeQuestion(questions.length, {
      subskill: 'Compound interest',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: true,
      prompt: `${money(principal)} is invested at ${rate}% per annum compounded annually for ${years} years. Calculate the accumulated amount.`,
      context: 'This checks whether you understand growth on growth. The examiner is testing compounding, not repeated addition.',
      learningIntent: 'Model yearly reinvestment with the correct growth factor.',
      decoder: 'Compound growth means the balance changes after each period, so the rate multiplies the new balance each time.',
      whyThisPath: 'The compound formula captures repeated multiplication by the same growth factor.',
      examinerFocus: 'Growth factor, exponent, substitution, and final amount.',
      methodPath: ['Convert the rate into a yearly growth factor.', 'Write the compound-growth formula.', 'Use the number of years as the exponent.', 'Evaluate and round at the end.'],
      successChecks: ['The growth factor is one plus the rate.', 'The exponent matches the number of periods.', 'The final amount exceeds the simple-interest amount over the same term.'],
      taskIds: ['task_finance_compound'],
      expectedOutcome: { kind: 'amount', value: money(amount) }
    }));
  });

  range(30).forEach((index) => {
    const price = 80000 + index * 3500;
    const rate = 8 + (index % 5);
    const years = 1 + (index % 4);
    const value = price * Math.pow(1 - rate / 100, years);
    questions.push(makeQuestion(questions.length, {
      subskill: 'Depreciation',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: true,
      prompt: `A machine costs ${money(price)} and depreciates at ${rate}% per year on the reducing balance method. Find its value after ${years} years.`,
      context: 'The context changes, but the mathematics is still exponential. The sign of the rate direction is the key distinction.',
      learningIntent: 'See depreciation as repeated multiplication by a decay factor below one.',
      decoder: 'Reducing balance means each year starts from the new, smaller value, not the original price.',
      whyThisPath: 'A decay factor below one models the repeated loss correctly.',
      examinerFocus: 'Correct decay factor, correct exponent, and a sensible reduced final value.',
      methodPath: ['Convert the percentage decrease into a decay factor.', 'Write the reducing-balance model.', 'Use the number of years as the exponent.', 'Evaluate and round to cents.'],
      successChecks: ['The factor is less than one.', 'The final value is less than the original cost.', 'The exponent matches the number of years.'],
      taskIds: ['task_finance_compound'],
      expectedOutcome: { kind: 'amount', value: money(value) }
    }));
  });

  range(30).forEach((index) => {
    const price = 2500 + index * 180;
    const inflation = 5 + (index % 6);
    const years = 2 + (index % 4);
    const future = price * Math.pow(1 + inflation / 100, years);
    questions.push(makeQuestion(questions.length, {
      subskill: 'Inflation and affordability',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: true,
      prompt: `A textbook costs ${money(price)} now. If inflation is ${inflation}% per year, estimate the price after ${years} years and explain why inflation is treated like exponential growth.`,
      context: 'This is a context question. The examiner wants both the calculation and the reason the model is exponential.',
      learningIntent: 'Connect percentage growth in prices to a repeated multiplication model.',
      decoder: 'Inflation adds a percentage of the current price, so each year builds on the new amount.',
      whyThisPath: 'Repeated percentage increase is exponential because the base amount keeps changing.',
      examinerFocus: 'Correct growth factor, correct future value, and a brief conceptual explanation.',
      methodPath: ['Turn the inflation percentage into a growth factor.', 'Write the future-value model.', 'Apply the number of years as the exponent.', 'Explain that each year grows from the updated price.'],
      successChecks: ['The growth factor is above one.', 'The future price is greater than the current price.', 'The explanation mentions repeated percentage growth on the new amount.'],
      taskIds: ['task_finance_compound'],
      expectedOutcome: { kind: 'amount_and_reason', value: `${money(future)}; exponential because the percentage is applied to the new price each year` }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
