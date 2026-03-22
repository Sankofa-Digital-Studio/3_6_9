const path = require('path');
const { readJson } = require('./question-bank/shared');

const ROOT = path.join(__dirname, '..');
const manifest = readJson(path.join(ROOT, 'data', 'question_bank_expanded', 'expanded_manifest.json'));
const failures = [];
let total = 0;

for (const topic of manifest.topics) {
  const payload = readJson(path.join(ROOT, topic.file.replace(/\//g, path.sep)));
  const ids = new Set();
  const prompts = new Set();
  if (payload.questions.length !== topic.count) {
    failures.push(`${topic.topicId}: manifest count mismatch`);
  }
  if (payload.questions.length < 150) {
    failures.push(`${topic.topicId}: expected at least 150 questions, found ${payload.questions.length}`);
  }
  for (const question of payload.questions) {
    if (ids.has(question.id)) failures.push(`${topic.topicId}: duplicate id ${question.id}`);
    ids.add(question.id);
    if (prompts.has(question.prompt)) failures.push(`${topic.topicId}: duplicate prompt ${question.prompt}`);
    prompts.add(question.prompt);
    ['decoder', 'whyThisPath', 'methodPath', 'cbtFrame', 'recoveryDrills', 'expectedOutcome'].forEach((key) => {
      if (question[key] === undefined || question[key] === null || (Array.isArray(question[key]) && question[key].length === 0)) {
        failures.push(`${topic.topicId}: question ${question.id} missing ${key}`);
      }
    });
  }
  total += payload.questions.length;
}

if (total !== manifest.totalQuestions) failures.push(`manifest total mismatch: ${manifest.totalQuestions} vs ${total}`);
if (failures.length) {
  console.error('Expanded question bank validation failed:');
  failures.forEach((item) => console.error(`- ${item}`));
  process.exit(1);
}
console.log(`Expanded question bank validation passed: ${manifest.topicCount} topics, ${manifest.totalQuestions} questions.`);
