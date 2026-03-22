const { range, createQuestionFactory } = require('../shared');

const topic = {
  id: 'euclidean_geometry',
  title: 'Euclidean Geometry',
  sourceRefs: ['src_mastery_blueprint']
};

function generate(context) {
  const makeQuestion = createQuestionFactory(topic, context);
  const questions = [];

  range(50).forEach((index) => {
    questions.push(makeQuestion(null, {
      subskill: 'Parallel line angle theorem',
      difficulty: index < 20 ? 'foundation' : 'baseline',
      marks: 4,
      calculatorAllowed: false,
      prompt: `Lines AB and CD are parallel, cut by transversal EF. Angle A${index + 1} is given. State the theorem you would use to find the matching angle on the second line and explain the reason in words.`,
      context: 'This is a reasons-first geometry question.',
      learningIntent: 'Name the theorem, not just the result.',
      decoder: 'Geometry marks live in the reason line as much as the statement line.',
      whyThisPath: 'Naming the theorem keeps the proof chain defensible and exam-ready.',
      examinerFocus: 'Correct theorem naming and correct reason language.',
      methodPath: ['Identify the line relationship.', 'Identify the angle relationship.', 'State the theorem name.', 'Link the theorem to the conclusion.'],
      successChecks: ['A valid theorem is named.', 'The relationship matches the diagram story.', 'The reason is written in words, not symbols only.'],
      expectedOutcome: { kind: 'statement', value: 'correct parallel-line theorem with reason' }
    }));
  });

  range(50).forEach((index) => {
    questions.push(makeQuestion(null, {
      subskill: 'Circle theorem proof chain',
      difficulty: 'baseline',
      marks: 5,
      calculatorAllowed: false,
      prompt: `In a circle geometry proof, a tangent touches the circle at T and a chord passes through T. State the theorem that links the angle between the tangent and chord to an angle in the opposite segment, then explain how that theorem would appear in a proof chain ${index + 1}.`,
      context: 'This is a theorem-to-proof translation question.',
      learningIntent: 'Turn a memorised theorem into a usable proof step.',
      decoder: 'The theorem name is only the start; the proof still needs a linked reason line.',
      whyThisPath: 'Proof marks come from theorem deployment, not theorem recitation alone.',
      examinerFocus: 'Correct theorem identification and correct proof use.',
      methodPath: ['Name the theorem.', 'State the linked angle relationship.', 'Explain which angle would be matched in the opposite segment.', 'Conclude how the proof chain moves forward.'],
      successChecks: ['The tangent-chord theorem is recognised.', 'The opposite segment angle is named or described.', 'The explanation reads like a proof reason.'],
      expectedOutcome: { kind: 'statement', value: 'tangent-chord theorem applied to the opposite segment' }
    }));
  });

  range(25).forEach((index) => {
    questions.push(makeQuestion(null, {
      subskill: 'Converse theorem check',
      difficulty: 'exam',
      marks: 4,
      calculatorAllowed: false,
      prompt: `A learner claims that two equal angles imply a pair of parallel lines in geometry scenario ${index + 1}. State the converse theorem that must be used and explain why converse language matters in proofs.`,
      context: 'This checks whether the learner knows the difference between a theorem and its converse.',
      learningIntent: 'Use converse theorems deliberately instead of assuming the forward theorem works backwards.',
      decoder: 'Converse means reversing the logic direction of the original theorem.',
      whyThisPath: 'Proof validity depends on the exact logic direction being justified.',
      examinerFocus: 'Correct converse naming and correct logical explanation.',
      methodPath: ['Identify the original theorem.', 'State its converse direction.', 'Explain why the converse is the required justification.', 'Link it back to the parallel-line conclusion.'],
      successChecks: ['The logic direction is reversed correctly.', 'The reason is not vague.', 'The conclusion matches the converse.'],
      expectedOutcome: { kind: 'statement', value: 'correct converse theorem with reversed logic direction explained' }
    }));
  });

  range(25).forEach((index) => {
    questions.push(makeQuestion(null, {
      subskill: 'Proof conclusion discipline',
      difficulty: 'stretch',
      marks: 4,
      calculatorAllowed: false,
      prompt: `In Euclidean proof scenario ${index + 1}, explain why the final line must restate exactly what was asked to prove, and describe one way learners lose marks by stopping one step too early.`,
      context: 'This is proof discipline, not theorem recall only.',
      learningIntent: 'Train conclusion discipline so proof chains land on the required statement.',
      decoder: 'A proof is only finished when the required statement is explicitly concluded.',
      whyThisPath: 'Stopping early leaves marks behind even if the ideas were almost there.',
      examinerFocus: 'Clear explanation of conclusion discipline and one realistic exam mistake.',
      methodPath: ['Read the exact prove statement.', 'Compare it with the last derived line.', 'Explain whether one more reason or conclusion step is needed.', 'State the risk of stopping too early.'],
      successChecks: ['The answer refers to the exact prove statement.', 'A realistic proof-ending mistake is identified.', 'The explanation is exam-focused.'],
      expectedOutcome: { kind: 'statement', value: 'explicit final prove statement required; early stopping costs conclusion marks' }
    }));
  });

  return { topic, questions };
}

module.exports = { topic, generate };
