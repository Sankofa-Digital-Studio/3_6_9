const { range, createQuestionFactory } = require('../shared');

const topic = {
  id: 'number_patterns',
  title: 'Number Patterns',
  sourceRefs: ['src_mastery_blueprint', 'src_tasks_bank', 'src_lesson_bank', 'src_number_patterns_task', 'src_number_patterns_lesson', 'src_sequences_lesson_arc', 'src_mayjune_2024_p1']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    const a = 2 + index;
    const d = 2 + (index % 7);
    const terms = [a, a + d, a + 2 * d, a + 3 * d];
    questions.push(makeQuestion(null, {
      subskill: 'Linear pattern rule',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `The first four terms of a pattern are ${terms.join(', ')}. Find the general term T(n) and explain why the pattern is linear.`,
      context: 'The examiner wants first-difference evidence, not a guessed rule.',
      learningIntent: 'Use constant first difference as evidence for a linear nth-term rule.',
      decoder: 'Constant first difference points to a linear general term.',
      whyThisPath: 'The difference table reveals the structure before any formula is written.',
      examinerFocus: 'Difference recognition, correct term rule, and a short reason.',
      methodPath: ['Find the first differences.', 'Recognise the pattern as linear.', 'Write the arithmetic nth-term rule.', 'Check the rule on the first term.'],
      successChecks: ['The first difference is constant.', 'The rule matches the listed terms.', 'The explanation mentions constant difference.'],
      taskIds: ['task_sequences_linear'],
      expectedOutcome: { kind: 'rule', value: `${d}n ${a - d >= 0 ? '+' : '-'} ${Math.abs(a - d)}` }
    }));
  });

  range(40).forEach((index) => {
    const a = 1 + (index % 4);
    const b = 2 + index;
    const c = -6 + (index % 11);
    const term = (n) => a * n * n + b * n + c;
    const terms = [term(1), term(2), term(3), term(4)];
    questions.push(makeQuestion(null, {
      subskill: 'Quadratic pattern rule',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `The first four terms of a pattern are ${terms.join(', ')}. Determine the rule T(n).`,
      context: 'This is a second-difference control question.',
      learningIntent: 'Move from second differences to a quadratic nth-term rule deliberately.',
      decoder: 'Constant second difference signals a quadratic rule.',
      whyThisPath: 'Second differences narrow the model before coefficient solving begins.',
      examinerFocus: 'Difference work, correct rule form, and a rule that reproduces the pattern.',
      methodPath: ['Find first differences.', 'Find second differences.', 'Recognise the quadratic structure.', 'Solve for the coefficients and test the rule.'],
      successChecks: ['The second difference is constant.', 'The rule matches the listed terms.', 'The coefficient on n squared is consistent with the second difference.'],
      taskIds: ['task_sequences_quadratic'],
      expectedOutcome: { kind: 'rule', value: `${a}n^2 + ${b}n ${c >= 0 ? '+' : '-'} ${Math.abs(c)}` }
    }));
  });

  range(30).forEach((index) => {
    const start = 6 + index;
    const diff = 3 + (index % 5);
    const position = 12 + index;
    const answer = start + (position - 1) * diff;
    questions.push(makeQuestion(null, {
      subskill: 'Requested term from rule',
      difficulty: 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `A linear pattern starts ${start}, ${start + diff}, ${start + 2 * diff}, ${start + 3 * diff}, ... Find T(${position}).`,
      context: 'This checks whether you can move from pattern observation to a later term efficiently.',
      learningIntent: 'Use the nth-term idea instead of listing every missing term.',
      decoder: 'Once the rule is clear, jump to the requested term number directly.',
      whyThisPath: 'The nth-term formula is faster and safer than repeated addition for distant positions.',
      examinerFocus: 'Correct rule and correct requested term.',
      methodPath: ['Identify the first term and common difference.', 'Write the linear nth-term formula.', 'Substitute the requested position.', 'Simplify to the target term.'],
      successChecks: ['The position number is correct.', 'The common difference is used consistently.', 'The final term fits the sequence direction.'],
      taskIds: ['task_sequences_linear'],
      expectedOutcome: { kind: 'value', value: String(answer) }
    }));
  });

  range(30).forEach((index) => {
    const dayOne = 15 + index;
    const increase = 4 + (index % 6);
    const day = 10 + index;
    const answer = dayOne + (day - 1) * increase;
    questions.push(makeQuestion(null, {
      subskill: 'Contextual pattern interpretation',
      difficulty: 'exam',
      marks: 5,
      calculatorAllowed: false,
      prompt: `A learner solves ${dayOne} questions on day 1 and increases the number solved by ${increase} each day. How many questions will the learner solve on day ${day}, and why is this an arithmetic pattern?`,
      context: 'The mathematics is unchanged, but the learner must decode the structure from words.',
      learningIntent: 'Translate a verbal growth story into a pattern model.',
      decoder: 'Equal increases from one day to the next signal an arithmetic pattern.',
      whyThisPath: 'Naming the constant increase reveals the pattern before any formula work starts.',
      examinerFocus: 'Correct arithmetic interpretation, correct term value, and a clear reason.',
      methodPath: ['Identify the starting value and daily increase.', 'Recognise the constant increase as arithmetic.', 'Write the nth-term formula for the day number.', 'Substitute the requested day and explain the pattern type.'],
      successChecks: ['The increase is constant.', 'The day number is treated as a term position.', 'The explanation mentions constant difference.'],
      taskIds: ['task_sequences_linear'],
      expectedOutcome: { kind: 'value_and_reason', value: `${answer}; arithmetic because the increase is constant` }
    }));
  });

  return { topic, questions };
}

module.exports = {
  topic,
  generate
};
