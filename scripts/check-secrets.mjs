import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const textExtensions = new Set([
  '.cjs',
  '.css',
  '.env',
  '.html',
  '.js',
  '.json',
  '.jsx',
  '.md',
  '.mjs',
  '.mts',
  '.ts',
  '.tsx',
  '.txt',
  '.xml',
  '.yaml',
  '.yml',
]);

const secretPatterns = [
  /-----BEGIN (?:RSA |EC |OPENSSH |PGP )?PRIVATE KEY-----/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bghp_[A-Za-z0-9]{36,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}\b/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\b(?:xox[baprs]-)[A-Za-z0-9-]{10,}\b/,
  /(?:api[_-]?key|client[_-]?secret|access[_-]?token|auth[_-]?token)\s*[=:]\s*[\"']?[A-Za-z0-9_\-.]{20,}/i,
];

let files;
try {
  files = execFileSync('git', ['ls-files', '-z'], {
    encoding: 'utf8',
  }).split('\0').filter(Boolean);
} catch {
  console.error('Secret scan requires a Git working tree.');
  process.exit(1);
}

const matches = [];
for (const file of files) {
  if (/\.(?:png|jpg|jpeg|gif|ico|woff2?|ttf|map)$/i.test(file)) {
    continue;
  }

  const dotIndex = file.lastIndexOf('.');
  if (dotIndex >= 0 && !textExtensions.has(file.slice(dotIndex).toLowerCase()) && !file.endsWith('.env')) {
    continue;
  }

  let content;
  try {
    content = readFileSync(file, 'utf8');
  } catch {
    continue;
  }

  for (const pattern of secretPatterns) {
    const match = content.match(pattern);
    if (match) {
      matches.push({ file, pattern: pattern.source });
      break;
    }
  }
}

if (matches.length > 0) {
  console.error(`Secret exposure check failed with ${matches.length} match(es):`);
  for (const match of matches) {
    console.error(`- ${match.file}`);
  }
  process.exit(1);
}

console.log('Secret exposure check passed with 0 matches.');
