const { range, percent, createQuestionFactory } = require('../shared');

const topic = {
  id: 'probability',
  title: 'Probability',
  sourceRefs: ['src_tasks_bank', 'src_lesson_bank', 'src_mayjune_2024_p1']
};

function formatFraction(num, den) {
  return `${num}/${den}`;
}

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(40).forEach((index) => {
    const red = 2 + index;
    const blue = 3 + (index % 7);
    const green = 4 + (index % 5);
    const total = red + blue + green;
    questions.push(makeQuestion(null, {
      subskill: 'Single event probability',
      difficulty: index < 15 ? 'foundation' : 'baseline',
      marks: 3,
      calculatorAllowed: false,
      prompt: `A bag contains ${red} red counters, ${blue} blue counters, and ${green} green counters. One counter is chosen at random. Find the probability of choosing a red counter.`,
      context: 'This is the base probability structure: favourable outcomes over total outcomes.',
      learningIntent: 'Translate a worded event into a clean probability fraction.',
      decoder: 'Count the target colour for the numerator and all counters for the denominator.',
      whyThisPath: 'One event and one sample space call for a direct favourable-over-total fraction.',
      examinerFocus: 'Correct favourable count, correct total count, and a simplified fraction.',
      methodPath: ['Count the favourable outcomes.', 'Count the total outcomes.', 'Write the fraction.', 'Simplify if possible.'],
      successChecks: ['The numerator matches the requested colour.', 'The denominator uses every counter.', 'The probability is below one.'],
      taskIds: ['task_probability_basic'],
      expectedOutcome: { kind: 'fraction', value: formatFraction(red, total) }
    }));
  });

  range(35).forEach((index) => {
    const sides = 6 + index;
    const threshold = 2 + (index % (sides - 1));
    const favourable = sides - threshold + 1;
    questions.push(makeQuestion(null, {
      subskill: 'Complement and at least reasoning',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `A fair die with ${sides} faces numbered 1 to ${sides} is rolled once. Find the probability of scoring at least ${threshold}. Then explain why a complement could also solve the question.`,
      context: 'This is a complement-thinking question: direct counting works, but complement language can be faster.',
      learningIntent: 'Recognise when “at least” invites a complement check.',
      decoder: 'At least a threshold means every score from that threshold upward is favourable.',
      whyThisPath: 'Either direct counting or one minus the lower scores will work; the point is to recognise the structure.',
      examinerFocus: 'Correct favourable count and a correct complement explanation.',
      methodPath: ['Count the outcomes that meet the threshold.', 'Write the probability as favourable over total.', 'State the complement event.', 'Explain how one minus the complement gives the same answer.'],
      successChecks: ['The threshold is included.', 'The total outcomes match the die.', 'The complement explanation names the lower outcomes correctly.'],
      taskIds: ['task_probability_basic'],
      expectedOutcome: { kind: 'fraction', value: formatFraction(favourable, sides) }
    }));
  });

  range(35).forEach((index) => {
    const red = 3 + index;
    const blue = 2 + (index % 6);
    const total = red + blue;
    questions.push(makeQuestion(null, {
      subskill: 'Without replacement tree reasoning',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: false,
      prompt: `A bag contains ${red} red balls and ${blue} blue balls. Two balls are drawn without replacement. Find the probability that the first ball is red and the second ball is blue.`,
      context: 'This checks whether you understand that the second stage uses a changed sample space.',
      learningIntent: 'Treat without-replacement events as dependent paths.',
      decoder: 'After the first draw, both the total and one colour count may change.',
      whyThisPath: 'Path multiplication keeps the stage-by-stage dependency visible.',
      examinerFocus: 'Correct first-stage fraction, correct second-stage fraction, and correct product.',
      methodPath: ['Write the probability of red on the first draw.', 'Adjust the counts for the second draw.', 'Write the probability of blue on the second draw.', 'Multiply along the path.'],
      successChecks: ['The second denominator is one less.', 'The blue numerator is unchanged if red came first.', 'The final probability matches the story.'],
      taskIds: ['task_probability_tree'],
      expectedOutcome: { kind: 'fraction', value: formatFraction(red * blue, total * (total - 1)) }
    }));
  });

  range(20).forEach((index) => {
    const total = 80 + index * 3;
    const soccer = 24 + index;
    const netball = 18 + (index % 10);
    const both = 5 + (index % 6);
    const union = soccer + netball - both;
    questions.push(makeQuestion(null, {
      subskill: 'Mutually inclusive events',
      difficulty: 'stretch',
      marks: 5,
      calculatorAllowed: false,
      prompt: `In a group of ${total} learners, ${soccer} play soccer, ${netball} play netball, and ${both} play both sports. Find the probability that a randomly chosen learner plays at least one of the two sports.`,
      context: 'This is the overlap trap. The overlap must be subtracted once.',
      learningIntent: 'Use the union rule correctly when events overlap.',
      decoder: 'At least one means the union, not the simple sum of the two groups.',
      whyThisPath: 'Subtracting the overlap once removes the double count.',
      examinerFocus: 'Correct union count and correct final probability.',
      methodPath: ['Add the two sport counts.', 'Subtract the overlap once.', 'Place the union over the total group size.', 'Simplify if appropriate.'],
      successChecks: ['The overlap is removed once.', 'The numerator is not larger than the total.', 'The probability is valid.'],
      taskIds: ['task_probability_basic'],
      expectedOutcome: { kind: 'fraction', value: formatFraction(union, total) }
    }));
  });

  range(20).forEach((index) => {
    const passed = 18 + index;
    const total = 40 + index * 3;
    const probability = passed / total;
    questions.push(makeQuestion(null, {
      subskill: 'Fraction and percentage interpretation',
      difficulty: 'baseline',
      marks: 3,
      calculatorAllowed: true,
      prompt: `Out of ${total} learners, ${passed} passed a short test. Estimate the probability that a randomly chosen learner passed, and give the answer as a fraction and a percentage.`,
      context: 'This checks movement between probability forms without changing meaning.',
      learningIntent: 'Convert a probability from fraction language to percentage language accurately.',
      decoder: 'A percentage is the same probability written out of one hundred.',
      whyThisPath: 'Writing the fraction first protects the meaning before converting to a percentage.',
      examinerFocus: 'Correct fraction and correct percentage conversion.',
      methodPath: ['Write favourable over total.', 'Simplify if needed.', 'Multiply by one hundred to convert to a percentage.', 'State both forms.'],
      successChecks: ['The fraction uses the original numbers.', 'The percentage matches the fraction value.', 'Both forms are present.'],
      taskIds: ['task_probability_basic'],
      expectedOutcome: { kind: 'fraction_and_percentage', value: `${formatFraction(passed, total)} and ${percent(probability * 100, 1)}` }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
