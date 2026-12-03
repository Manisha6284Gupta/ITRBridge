// Try to move the new session to the repo directory.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const id = 'ses_dcf39000bffeg4RCQJ8aLoMmz1';
const dir = 'C:\\Users\\Manisha\\OneDrive\\Desktop\\ITRBridge\\ITRBridge';

const attempts = [
  ['PATCH', `/api/session/${id}`, { directory: dir }],
  ['PATCH', `/api/session/${id}`, { location: { directory: dir } }],
  ['POST', `/api/session/${id}/move`, { directory: dir }],
];

for (const [method, path, body] of attempts) {
  const r = spawnSync(exe, ['api', method, path, '--data', JSON.stringify(body)], { encoding: 'utf8' });
  console.log(method, path, JSON.stringify(body), '->', r.status);
  console.log(r.stdout.trim().slice(0, 400));
  if (r.stderr) console.log('stderr', r.stderr.trim().slice(0, 300));
}
const g = spawnSync(exe, ['api', 'GET', `/api/session/${id}`], { encoding: 'utf8' });
console.log('session', g.stdout.trim());
