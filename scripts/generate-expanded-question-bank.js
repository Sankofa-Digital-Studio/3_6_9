const path = require('path');
const { ensureDir, readJson, writeJson } = require('./question-bank/shared');
const { buildSourceCatalog } = require('./question-bank/source-catalog');
const topicModules = require('./question-bank/expanded-topics');

const ROOT = path.join(__dirname, '..');
const OUTPUT_DIR = path.join(ROOT, 'data', 'question_bank_expanded');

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

  return {
    mastery,
    blueprintTopicsById,
    lessonsById,
    tasksById,
    errorPatterns,
    sourcesById,
    supportByTopic: {
      calculus: {
        toolbox: ['Differentiate first before interpreting.', 'Stationary points come from derivative equals zero.', 'Use the original function for y-values.'],
        miniDrills: ['Three derivative rules.', 'Three tangent gradients.', 'Two turning-point classifications.'],
        cbtThought: 'Calculus feels like too many rules at once.',
        cbtResponse: 'Each calculus question starts with one decision: differentiate, then interpret.',
        firstAction: 'Differentiate before doing anything else.',
        lessonIds: []
      },
      inverses: {
        toolbox: blueprintTopicsById.functions?.toolbox || ['Swap x and y.', 'Solve for y.', 'Restrict domain if the function is not one-to-one.'],
        miniDrills: ['Three linear inverses.', 'Three composition checks.', 'Two restricted-domain inverse questions.'],
        cbtThought: 'Inverse questions feel like magic steps.',
        cbtResponse: 'They are not magic. Swap, solve, and check whether the function is one-to-one.',
        firstAction: 'Write y = f(x) before swapping.',
        lessonIds: ['lesson_functions_01']
      },
      functions_graphs: {
        toolbox: blueprintTopicsById.functions?.toolbox || ['Read intercepts from the equation.', 'Use transformed form to read shifts.', 'State domain and range carefully.'],
        miniDrills: ['Three graph-feature reads.', 'Three asymptote questions.', 'Two transformation descriptions.'],
        cbtThought: 'Graphs feel visual, so I do not know where to start.',
        cbtResponse: 'Start from the equation. The features are already there before the sketch.',
        firstAction: 'Read the form of the function before sketching.',
        lessonIds: ['lesson_functions_01']
      },
      inequalities: {
        toolbox: ['Find the critical values first.', 'Use a sign chart for quadratic and rational inequalities.', 'Check whether endpoints are included or excluded.'],
        miniDrills: ['Three linear inequalities.', 'Three quadratic sign charts.', 'Two rational interval checks.'],
        cbtThought: 'Inequalities confuse me because the answer is not one number.',
        cbtResponse: 'The answer is an interval story. Boundaries first, then test the intervals.',
        firstAction: 'Find the boundaries before testing signs.',
        lessonIds: []
      },
      trigonometry: {
        toolbox: blueprintTopicsById.trigonometry?.toolbox || ['Use reference angles.', 'Name the identity before substituting.', 'Check the interval.'],
        miniDrills: blueprintTopicsById.trigonometry?.mini_drills || ['Three exact values.', 'Three interval equations.', 'Two graph features.'],
        cbtThought: blueprintTopicsById.trigonometry?.cbt?.doubt_trigger || 'Trig looks different every time.',
        cbtResponse: blueprintTopicsById.trigonometry?.cbt?.encouragement || 'Convert, simplify, then solve calmly.',
        firstAction: 'Name the ratio or identity before solving.',
        lessonIds: []
      },
      analytical_geometry: {
        toolbox: blueprintTopicsById.analytical_geometry?.toolbox || ['Write the formula before substituting.', 'Use brackets around coordinates.', 'Check the sign carefully.'],
        miniDrills: blueprintTopicsById.analytical_geometry?.mini_drills || ['Three gradient questions.', 'Three line equations.', 'Two midpoint-distance links.'],
        cbtThought: blueprintTopicsById.analytical_geometry?.cbt?.doubt_trigger || 'Coordinate signs always trick me.',
        cbtResponse: blueprintTopicsById.analytical_geometry?.cbt?.encouragement || 'Structure beats speed in coordinate geometry.',
        firstAction: 'Write the formula before substitution.',
        lessonIds: []
      },
      euclidean_geometry: {
        toolbox: blueprintTopicsById.euclidean_geometry?.toolbox || ['Name the theorem.', 'Write the reason next to the statement.', 'Conclude exactly what was asked.'],
        miniDrills: blueprintTopicsById.euclidean_geometry?.mini_drills || ['Two proof chains.', 'Two theorem-name recalls.', 'Two converse checks.'],
        cbtThought: blueprintTopicsById.euclidean_geometry?.cbt?.doubt_trigger || 'Proofs collapse when I forget the reason.',
        cbtResponse: blueprintTopicsById.euclidean_geometry?.cbt?.encouragement || 'Reasons earn the marks; name them line by line.',
        firstAction: 'Write the theorem name before the conclusion.',
        lessonIds: []
      },
      finance_growth_decay: {
        toolbox: ['Label principal, rate, and time.', 'Choose growth or decay before substituting.', 'Round only at the end.'],
        miniDrills: ['Three compound growth questions.', 'Three depreciation questions.', 'Two solve-for-time questions.'],
        cbtThought: 'Finance has too many words.',
        cbtResponse: 'The words only tell you which exponential model to use.',
        firstAction: 'Underline principal, rate, and time.',
        lessonIds: ['lesson_finance_01']
      },
      probability_counting_principle: {
        toolbox: ['Count the stages first.', 'If order matters, keep the positions separate.', 'Probability can be built from counts of favourable over total outcomes.'],
        miniDrills: ['Three multiplication-principle questions.', 'Three arrangement counts.', 'Two probability-from-counting questions.'],
        cbtThought: 'Counting questions feel messy because there are too many options.',
        cbtResponse: 'Break the problem into stages. One stage at a time reduces the mess.',
        firstAction: 'List the choice stages before calculating.',
        lessonIds: ['lesson_probability_01']
      }
    }
  };
}

function main() {
  const context = buildSupportContext();
  ensureDir(OUTPUT_DIR);
  const manifest = {
    version: 1,
    generatedAt: new Date().toISOString(),
    title: 'Expanded Topic Question Bank',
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
      file: `data/question_bank_expanded/${topic.id}.json`,
      sourceRefIds: topic.sourceRefs
    });
    manifest.totalQuestions += questions.length;
  }

  manifest.topicCount = manifest.topics.length;
  writeJson(path.join(OUTPUT_DIR, 'expanded_manifest.json'), manifest);
  console.log(`Generated ${manifest.totalQuestions} expanded-topic questions across ${manifest.topicCount} topics.`);
}

main();
