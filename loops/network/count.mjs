// Browsers of strangers that started a feed, from the last published metrics snapshot. Before the counter existed the honest answer is 0.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const m = JSON.parse(readFileSync(join(dirname(fileURLToPath(import.meta.url)), '../../ops/metrics/latest.json'), 'utf8'));
console.log(m.daily.filter((r) => r.name === 'feeds_started').reduce((n, r) => n + r.count, 0));
