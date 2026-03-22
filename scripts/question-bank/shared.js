const fs = require('fs');
const path = require('path');

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, 'utf8'));
}

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
}

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function range(count) {
  return Array.from({ length: count }, (_, index) => index);
}

function pad(number, width = 3) {
  return String(number).padStart(width, '0');
}

function fallbackTitleFromPath(filePath) {
  return path.basename(filePath).replace(/[-_]+/g, ' ').replace(/\.html?$/i, '').trim();
}

function extractHtmlTitle(filePath) {
  if (!fs.existsSync(filePath)) {
    return null;
  }
  const source = fs.readFileSync(filePath, 'utf8');
  const match = source.match(/<title>([\s\S]*?)<\/title>/i);
  return match ? match[1].replace(/\s+/g, ' ').trim() : fallbackTitleFromPath(filePath);
}

function money(value) {
  return `R${Number(value).toFixed(2)}`;
}

function decimal(value, digits = 2) {
  return Number(value).toFixed(digits).replace(/\.00$/, '');
}

function percent(value, digits = 1) {
  return `${Number(value).toFixed(digits).replace(/\.0$/, '')}%`;
}

function sample(items, index) {
  return items[index % items.length];
}

function createQuestionFactory(topic, context) {
  let sequence = 0;
  return function createQuestion(_unusedIndex, partial) {
    const index = sequence;
    sequence += 1;
    const support = context.supportByTopic[topic.id] || {};
    const patternSummaries = (partial.patternKeys || [])
      .map((key) => context.errorPatterns[key])
      .filter(Boolean);
    const taskSummaries = (partial.taskIds || [])
      .map((id) => context.tasksById[id])
      .filter(Boolean);
    const lessonSummaries = (support.lessonIds || [])
      .map((id) => context.lessonsById[id])
      .filter(Boolean)
      .slice(0, 2)
      .map((lesson) => lesson.title);

    const cbtFrame = partial.cbtFrame || {
      panicThought: partial.panicThought || support.cbtThought || 'This looks new, so I must be stuck.',
      coachResponse: partial.coachResponse || support.cbtResponse || 'It is only new in appearance. Start with the first named structure and follow the routine.',
      firstAction: partial.firstAction || support.firstAction || (support.toolbox && support.toolbox[0]) || 'Write the structure before solving.'
    };

    const recoveryDrills = partial.recoveryDrills || taskSummaries.map((task) => task.title).slice(0, 3);
    const fallbackDrills = (support.miniDrills || []).slice(0, 3);

    return {
      id: `${topic.id}_${pad(index + 1)}`,
      paperId: 'paper1',
      topicId: topic.id,
      topicTitle: topic.title,
      subskill: partial.subskill,
      difficulty: partial.difficulty,
      marks: partial.marks,
      calculatorAllowed: partial.calculatorAllowed !== false,
      prompt: partial.prompt,
      context: partial.context,
      learningIntent: partial.learningIntent,
      decoder: partial.decoder,
      whyThisPath: partial.whyThisPath,
      examinerFocus: partial.examinerFocus,
      methodPath: partial.methodPath,
      successChecks: partial.successChecks,
      commonTraps: partial.commonTraps || patternSummaries.flatMap((pattern) => pattern.steps.slice(0, 2)).slice(0, 3),
      cbtFrame,
      recoveryDrills: recoveryDrills.length ? recoveryDrills : fallbackDrills,
      expectedOutcome: partial.expectedOutcome,
      sourceRefs: topic.sourceRefs,
      sourceEvidence: {
        toolbox: partial.toolbox || (support.toolbox || []).slice(0, 3),
        miniDrills: partial.miniDrills || (support.miniDrills || []).slice(0, 3),
        lessonAnchors: lessonSummaries,
        patternKeys: partial.patternKeys || [],
        taskIds: partial.taskIds || []
      }
    };
  };
}

module.exports = {
  readJson,
  writeJson,
  ensureDir,
  range,
  pad,
  extractHtmlTitle,
  fallbackTitleFromPath,
  money,
  decimal,
  percent,
  sample,
  createQuestionFactory
};
