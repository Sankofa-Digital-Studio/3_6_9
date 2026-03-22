const { range, decimal, percent, createQuestionFactory } = require('../shared');

const topic = {
  id: 'probability_counting_principle',
  title: 'Probability (Counting Principle)',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_lesson_bank']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const shirts = 3 + (index % 7);
    const trousers = 2 + (index % 5);
    const shoes = 2 + (index % 4);
    const total = shirts * trousers * shoes;
    questions.push(makeQuestion(null, {
      subskill: 'Multiplication principle',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 3,
      calculatorAllowed: false,
      prompt: `A learner has ${shirts} shirts, ${trousers} pairs of trousers, and ${shoes} pairs of shoes. How many different outfits can be made?`,
      context: 'This is pure counting principle: one independent choice multiplied by the next.',
      learningIntent: 'See multiplication principle as counting ordered choice stages.',
      decoder: 'Independent choice stages multiply, they do not add.',
      whyThisPath: 'Each shirt can pair with every trouser and every shoe option.',
      examinerFocus: 'Correct stage counting and correct final total.',
      methodPath: ['Identify the number of choices at each stage.', 'Multiply the stage counts.', 'State the total number of outcomes.', 'Check that the answer is not obtained by adding.'],
      successChecks: ['The stages are independent.', 'The operation is multiplication.', 'The final count is plausible.'],
      expectedOutcome: { kind: 'count', value: String(total) }
    }));
  });

  range(40).forEach((index) => {
    const digits = 4 + index;
    const letters = 3 + (index % 10);
    const total = digits * letters * letters;
    questions.push(makeQuestion(null, {
      subskill: 'Code counting',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `A code is made from one digit followed by two letters. If there are ${digits} allowed digits and ${letters} allowed letters, how many codes are possible if repetition of letters is allowed?`,
      context: 'This is stage counting in a code context.',
      learningIntent: 'Build counting-principle fluency in ordered code scenarios.',
      decoder: 'Each slot has its own number of choices, and repetition means the same count can appear again.',
      whyThisPath: 'Ordered positions with independent choices multiply.',
      examinerFocus: 'Correct recognition of ordered slots and correct product.',
      methodPath: ['Count the choices for each slot.', 'Use the same letter count twice because repetition is allowed.', 'Multiply the slot counts.', 'State the total number of codes.'],
      successChecks: ['Slot order is respected.', 'Repetition is handled correctly.', 'The final count is a product.'],
      expectedOutcome: { kind: 'count', value: String(total) }
    }));
  });

  range(30).forEach((index) => {
    const people = 6 + index;
    const seats = 3 + (index % 4);
    let arrangements = 1;
    for (let step = 0; step < seats; step += 1) arrangements *= (people - step);
    questions.push(makeQuestion(null, {
      subskill: 'Arrangement counting',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: false,
      prompt: `How many ways can ${seats} different seats be filled from ${people} learners if order matters?`,
      context: 'This is counting principle with order importance.',
      learningIntent: 'Distinguish between selection and arrangement by checking whether position matters.',
      decoder: 'If order matters, the first seat, second seat, and third seat are different stages.',
      whyThisPath: 'Each seat removes one person from the next stage count.',
      examinerFocus: 'Correct recognition that order matters and a correct product.',
      methodPath: ['Read that order matters.', 'Count choices for the first seat.', 'Reduce the count for each next seat.', 'Multiply the stage counts.'],
      successChecks: ['The stage counts reduce correctly.', 'Order is treated as important.', 'The final count is not a simple combination.'],
      expectedOutcome: { kind: 'count', value: String(arrangements) }
    }));
  });

  range(30).forEach((index) => {
    const red = 4 + index;
    const blue = 3 + (index % 6);
    const total = red + blue;
    const favourable = red * (red - 1);
    const all = total * (total - 1);
    const probability = favourable / all;
    questions.push(makeQuestion(null, {
      subskill: 'Probability from counting outcomes',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: true,
      prompt: `A bag contains ${red} red balls and ${blue} blue balls. Two balls are drawn without replacement. Find the probability that both balls are red, first by counting favourable outcomes and then by giving the probability.`,
      context: 'This connects counting principle and probability.',
      learningIntent: 'See probability as favourable counts over total ordered outcomes.',
      decoder: 'Count the successful ordered outcomes and divide by all ordered outcomes.',
      whyThisPath: 'Counting outcomes makes the probability structure visible before simplifying.',
      examinerFocus: 'Correct favourable count, correct total count, and correct probability.',
      methodPath: ['Count the favourable ordered outcomes.', 'Count all ordered outcomes.', 'Form the probability fraction.', 'Simplify or give a decimal if requested.'],
      successChecks: ['The favourable count reflects without replacement.', 'The total count reflects order.', 'The probability is below one.'],
      expectedOutcome: { kind: 'fraction_and_decimal', value: `${favourable}/${all} and ${percent(probability * 100, 1)}` }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
