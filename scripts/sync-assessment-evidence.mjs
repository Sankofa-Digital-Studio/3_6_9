// Run with the path to a reviewed Sankofa visual library checkout.
// Updating the public digest still requires explicit review.
import {readFileSync,writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {createHash} from 'node:crypto';
if (!process.argv[2]) throw new Error('Provide a visual library checkout');
const source=resolve(process.argv[2],'templates/assessment-evidence/assessment-evidence.mjs');
const bytes=readFileSync(source,'utf8').replace(/\r\n/g,'\n');
if (!bytes.includes('renderAssessmentEvidence')) throw new Error('Incompatible component');
writeFileSync(new URL('../pilot/assessment-evidence.mjs',import.meta.url),bytes);
console.log('Component SHA-256',createHash('sha256').update(bytes).digest('hex'));
