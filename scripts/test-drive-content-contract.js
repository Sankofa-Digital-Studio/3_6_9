const fs = require('fs');
const path = require('path');

const root = path.resolve(process.argv[2] || process.cwd());
const manifestPath = path.join(root, 'data', 'nsc_drive_sources.json');
const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8').replace(/^\uFEFF/, ''));

if (manifest.count !== 14 || manifest.items?.length !== 14) {
  throw new Error(`Expected 14 student Drive sources, received ${manifest.items?.length || 0}`);
}

for (const item of manifest.items) {
  if (item.audience !== 'student') throw new Error(`Non-student source exposed: ${item.id}`);
  if (!item.drive_file_id || !/^https:\/\/drive\.google\.com\/uc\?export=download&id=/.test(item.download_url || '')) {
    throw new Error(`Missing verified Drive download metadata: ${item.id}`);
  }
  const contentFile = path.join(root, String(item.content_path || '').replace(/^\.\//, ''));
  if (!fs.existsSync(contentFile)) throw new Error(`Missing extracted content: ${item.content_path}`);
  const html = fs.readFileSync(contentFile, 'utf8');
  if (!html.includes(item.drive_file_id)) throw new Error(`Content page missing its Drive source link: ${item.id}`);
}

const forbidden = [
  path.join(root, 'assets', 'library', 'nsc_mathematics_august'),
  path.join(root, 'server', 'private-library'),
];
for (const target of forbidden) {
  if (fs.existsSync(target)) throw new Error(`Forbidden binary/private bundle directory exists: ${target}`);
}

console.log('OK: Drive-backed NSC content contract');
