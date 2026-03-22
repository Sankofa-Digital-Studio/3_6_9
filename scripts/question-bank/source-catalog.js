const path = require('path');
const { extractHtmlTitle, fallbackTitleFromPath } = require('./shared');

const SOURCE_ENTRIES = [
  {
    id: 'src_mastery_blueprint',
    type: 'json',
    topicIds: ['algebra', 'functions', 'logarithms', 'exponentials', 'number_patterns', 'series'],
    filePath: path.join('data', 'mastery_blueprint.json'),
    title: 'Mastery Blueprint'
  },
  {
    id: 'src_tasks_bank',
    type: 'json',
    topicIds: ['algebra', 'functions', 'logarithms', 'exponentials', 'finance', 'probability', 'number_patterns', 'series'],
    filePath: path.join('data', 'tasks_bank.json'),
    title: 'Tasks Bank'
  },
  {
    id: 'src_error_map',
    type: 'json',
    topicIds: ['algebra', 'functions', 'logarithms', 'exponentials'],
    filePath: path.join('data', 'error_map.json'),
    title: 'Error Map'
  },
  {
    id: 'src_lesson_bank',
    type: 'json',
    topicIds: ['finance', 'probability', 'functions', 'number_patterns', 'series'],
    filePath: path.join('data', 'lesson_bank.json'),
    title: 'Lesson Bank'
  },
  {
    id: 'src_algebra_masterclass',
    type: 'html',
    topicIds: ['algebra'],
    filePath: path.join('assets', 'library', 'uploads', 'lessons', 'algebra-over-everything.html')
  },
  {
    id: 'src_kmethod_masterclass',
    type: 'html',
    topicIds: ['algebra'],
    filePath: path.join('assets', 'library', 'uploads', 'lessons', 'k-method-masterclass.html')
  },
  {
    id: 'src_quadratics_exam',
    type: 'html',
    topicIds: ['algebra'],
    filePath: path.join('assets', 'library', 'uploads', 'answers', 'section-1-quadratics.html')
  },
  {
    id: 'src_functions_support',
    type: 'html',
    topicIds: ['functions'],
    filePath: path.join('assets', 'library', 'uploads', 'support', 'q4-functions-support.html')
  },
  {
    id: 'src_functions_support_v2',
    type: 'html',
    topicIds: ['functions'],
    filePath: path.join('assets', 'library', 'uploads', 'support', 'q4-functions-support-v2.html')
  },
  {
    id: 'src_logs_support',
    type: 'html',
    topicIds: ['logarithms'],
    filePath: path.join('assets', 'library', 'uploads', 'support', 'q5-logs-support.html')
  },
  {
    id: 'src_logs_rescue',
    type: 'html',
    topicIds: ['logarithms', 'exponentials'],
    filePath: path.join('assets', 'library', 'uploads', 'support', 'log-laws-rescue-q4-q8.html')
  },
  {
    id: 'src_logs_answers',
    type: 'html',
    topicIds: ['logarithms', 'exponentials'],
    filePath: path.join('assets', 'library', 'uploads', 'answers', 'section-2-logs.html')
  },
  {
    id: 'src_number_patterns_task',
    type: 'html',
    topicIds: ['number_patterns', 'series'],
    filePath: path.join('assets', 'library', 'uploads', 'tasks', 'number-sequences-foundation-task.html')
  },
  {
    id: 'src_number_patterns_lesson',
    type: 'html',
    topicIds: ['number_patterns', 'series'],
    filePath: path.join('assets', 'library', 'uploads', 'lessons', 'number-sequences-series-intro.html')
  },
  {
    id: 'src_sequences_lesson_arc',
    type: 'html',
    topicIds: ['number_patterns', 'series'],
    filePath: path.join('assets', 'library', 'uploads', 'lessons', 'number-patterns-sequences-series-learning-arc.html')
  },
  {
    id: 'src_mayjune_2024_p1',
    type: 'html',
    topicIds: ['algebra', 'functions', 'logarithms', 'exponentials', 'finance', 'probability', 'number_patterns', 'series'],
    filePath: path.join('assets', 'library', 'war_room_math_nsc', 'mayjune24.html')
  }
];

function buildSourceCatalog(rootDir) {
  const byId = {};
  for (const entry of SOURCE_ENTRIES) {
    const absolutePath = path.join(rootDir, entry.filePath);
    const title = entry.type === 'html'
      ? extractHtmlTitle(absolutePath) || fallbackTitleFromPath(entry.filePath)
      : entry.title;
    byId[entry.id] = {
      id: entry.id,
      type: entry.type,
      topicIds: entry.topicIds,
      filePath: entry.filePath,
      title
    };
  }
  return byId;
}

module.exports = {
  SOURCE_ENTRIES,
  buildSourceCatalog
};
