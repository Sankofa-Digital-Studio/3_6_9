const path = require('path');
const { readJson } = require('./question-bank/shared');

const ROOT = path.join(__dirname, '..');
const manifestPath = path.join(ROOT, 'data', 'question_bank', 'paper1_manifest.json');
const manifest = readJson(manifestPath);

const failures = [];
let total = 0;
for (const topic of manifest.topics) {
  const filePath = path.join(ROOT, topic.file.replace(/\//g, path.sep));
  const payload = readJson(filePath);
  const ids = new Set();
  const prompts = new Set();
  if (payload.questions.length !== topic.count) {
    failures.push(`${topic.topicId}: manifest count ${topic.count} does not match file count ${payload.questions.length}`);
  }
  if (payload.questions.length < 150) {
    failures.push(`${topic.topicId}: expected at least 150 questions, found ${payload.questions.length}`);
  }
  for (const question of payload.questions) {
    if (ids.has(question.id)) {
      failures.push(`${topic.topicId}: duplicate id ${question.id}`);
    }
    ids.add(question.id);
    if (prompts.has(question.prompt)) {
      failures.push(`${topic.topicId}: duplicate prompt ${question.prompt}`);
    }
    prompts.add(question.prompt);
    ['decoder', 'whyThisPath', 'methodPath', 'cbtFrame', 'recoveryDrills', 'expectedOutcome'].forEach((key) => {
      if (question[key] === undefined || question[key] === null || (Array.isArray(question[key]) && question[key].length === 0)) {
        failures.push(`${topic.topicId}: question ${question.id} missing ${key}`);
      }
    });
  }
  total += payload.questions.length;
}

if (total !== manifest.totalQuestions) {
  failures.push(`manifest total ${manifest.totalQuestions} does not match computed total ${total}`);
}

if (failures.length) {
  console.error('Question bank validation failed:');
  failures.forEach((failure) => console.error(`- ${failure}`));
  process.exit(1);
}

console.log(`Question bank validation passed: ${manifest.topicCount} topics, ${manifest.totalQuestions} questions.`);
