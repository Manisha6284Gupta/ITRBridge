// Send a prompt to one opencode session through the local server, with no shell quoting.
// Usage: node uiux3-send.cjs <sessionID> <text-file>
const { spawnSync } = require('node:child_process');
const { readFileSync } = require('node:fs');

const [session, file] = process.argv.slice(2);
if (!session || !file) {
  console.error('usage: node uiux3-send.cjs <sessionID> <text-file>');
  process.exit(2);
}
const text = readFileSync(file, 'utf8').trim();
const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const result = spawnSync(
  exe,
  ['api', 'POST', `/api/session/${session}/prompt`, '--data', JSON.stringify({ text })],
  { encoding: 'utf8' },
);
console.log('status', result.status);
console.log(result.stdout);
if (result.stderr) console.log('stderr', result.stderr);
