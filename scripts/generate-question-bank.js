const path = require('path');
const { ensureDir, readJson, writeJson } = require('./question-bank/shared');
const { buildSourceCatalog } = require('./question-bank/source-catalog');
const topicModules = require('./question-bank/topics');

const ROOT = path.join(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'data', 'question_bank');

function buildSupportContext() {
  const mastery = readJson(path.join(ROOT, 'data', 'mastery_blueprint.json'));
  const tasks = readJson(path.join(ROOT, 'data', 'tasks_bank.json'));
  const errors = readJson(path.join(ROOT, 'data', 'error_map.json'));
  const lessons = readJson(path.join(ROOT, 'data', 'lesson_bank.json'));
  const sourcesById = buildSourceCatalog(ROOT);

  const blueprintTopicsById = Object.fromEntries((mastery.topics || []).map((topic) => [topic.topic_id, topic]));
  const lessonsById = Object.fromEntries((lessons || []).map((lesson) => [lesson.id, lesson]));
  const tasksById = Object.fromEntries((tasks || []).map((task) => [task.id, task]));
  const errorPatterns = Object.fromEntries((errors || []).map((error) => [error.key, error]));

  const supportByTopic = {
    algebra: {
      toolbox: blueprintTopicsById.algebraic_equations?.toolbox || [],
      miniDrills: blueprintTopicsById.algebraic_equations?.mini_drills || [],
      cbtThought: blueprintTopicsById.algebraic_equations?.cbt?.doubt_trigger,
      cbtResponse: blueprintTopicsById.algebraic_equations?.cbt?.encouragement,
      firstAction: 'Write the structure and choose the algebra weapon before moving.',
      lessonIds: []
    },
    functions: {
      toolbox: blueprintTopicsById.functions?.toolbox || [],
      miniDrills: blueprintTopicsById.functions?.mini_drills || [],
      cbtThought: blueprintTopicsById.functions?.cbt?.doubt_trigger,
      cbtResponse: blueprintTopicsById.functions?.cbt?.encouragement,
      firstAction: 'Read the bracket order before substituting.',
      lessonIds: ['lesson_functions_01']
    },
    logarithms: {
      toolbox: blueprintTopicsById.logarithms_exponentials?.toolbox || [],
      miniDrills: blueprintTopicsById.logarithms_exponentials?.mini_drills || [],
      cbtThought: blueprintTopicsById.logarithms_exponentials?.cbt?.doubt_trigger,
      cbtResponse: blueprintTopicsById.logarithms_exponentials?.cbt?.encouragement,
      firstAction: 'Write the domain before you combine any logs.',
      lessonIds: []
    },
    exponentials: {
      toolbox: blueprintTopicsById.logarithms_exponentials?.toolbox || [],
      miniDrills: blueprintTopicsById.logarithms_exponentials?.mini_drills || [],
      cbtThought: 'I cannot solve it because the bases look different.',
      cbtResponse: 'Different bases only change the tool choice. Rewrite first, then decide whether to take logs.',
      firstAction: 'Check whether the bases can be matched before doing anything else.',
      lessonIds: []
    },
    finance: {
      toolbox: ['Name the principal, rate, and time before calculating.', 'Decide whether growth is simple, compound, or reducing balance.', 'Round only at the end.'],
      miniDrills: ['Three simple-interest substitutions.', 'Three compound-growth substitutions.', 'Two depreciation interpretations.'],
      cbtThought: 'All finance questions look like too many words.',
      cbtResponse: 'The words only tell you which growth model to use. Label the variables and the structure becomes simple.',
      firstAction: 'Underline the principal, rate, and time in the context.',
      lessonIds: ['lesson_finance_01']
    },
    probability: {
      toolbox: ['Write the event in words first.', 'Count the sample space carefully.', 'Use complements and tree paths when they reduce the workload.'],
      miniDrills: ['Three single-event fractions.', 'Three without-replacement tree paths.', 'Two union questions with overlap.'],
      cbtThought: 'Probability feels random, so I cannot control it.',
      cbtResponse: 'The context may be random, but the method is structured. Define the event, count the outcomes, then calculate.',
      firstAction: 'Write the event being asked for before counting anything.',
      lessonIds: ['lesson_probability_01']
    },
    number_patterns: {
      toolbox: blueprintTopicsById.number_patterns_sequences?.toolbox || ['Check first differences before guessing a rule.', 'Check second differences if the first differences are not constant.', 'Test your rule on the first two terms.'],
      miniDrills: blueprintTopicsById.number_patterns_sequences?.mini_drills || ['Three linear rule checks.', 'Three quadratic rule checks.', 'Two contextual pattern translations.'],
      cbtThought: 'I never know the rule quickly enough.',
      cbtResponse: 'You do not need to guess. Differences reveal the rule step by step.',
      firstAction: 'Build the difference table before forming the rule.',
      lessonIds: ['lesson_number_patterns_01']
    },
    series: {
      toolbox: ['Decide whether the question wants one term or a sum.', 'Separate arithmetic formulas from geometric formulas.', 'Check whether the pattern changes by addition or multiplication.'],
      miniDrills: ['Three arithmetic sums.', 'Three geometric sums.', 'Two nth-term identifications.'],
      cbtThought: 'I mix up sequence and series formulas under pressure.',
      cbtResponse: 'Read the command word first. If it says sum, choose the sum formula; if it says term, choose the term formula.',
      firstAction: 'Circle whether the question asks for a term or a sum.',
      lessonIds: ['lesson_sequences_series_01']
    }
  };

  return {
    mastery,
    blueprintTopicsById,
    tasksById,
    errorPatterns,
    lessonsById,
    sourcesById,
    supportByTopic
  };
}

function main() {
  const context = buildSupportContext();
  ensureDir(OUTPUT_DIR);
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    paperId: 'paper1',
    title: 'Paper 1 Question Bank',
    topicCount: 0,
    totalQuestions: 0,
    topics: []
  };

  for (const topicModule of topicModules) {
    const { topic, questions } = topicModule.generate(context);
    const topicSources = topic.sourceRefs.map((id) => context.sourcesById[id]).filter(Boolean);
    const payload = {
      version: 1,
      generatedAt: manifest.generatedAt,
      paperId: 'paper1',
      topicId: topic.id,
      title: topic.title,
      count: questions.length,
      sourceRefs: topicSources,
      questions
    };
    writeJson(path.join(OUTPUT_DIR, `${topic.id}.json`), payload);
    manifest.topics.push({
      topicId: topic.id,
      title: topic.title,
      count: questions.length,
      file: `data/question_bank/${topic.id}.json`,
      sourceRefIds: topic.sourceRefs
    });
    manifest.totalQuestions += questions.length;
  }

  manifest.topicCount = manifest.topics.length;
  writeJson(path.join(OUTPUT_DIR, 'paper1_manifest.json'), manifest);
  console.log(`Generated ${manifest.totalQuestions} Paper 1 questions across ${manifest.topicCount} topics.`);
}

main();
