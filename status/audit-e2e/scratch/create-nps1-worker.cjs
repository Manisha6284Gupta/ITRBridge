// Create the single NPS-1 implementation worker and set its required model.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const dir = 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge';
const title = 'nps-1-implementation';
const model = { providerID: 'deploy', id: 'glm-5.3-flash' };

function api(method, path, body) {
  const args = ['api', method, path];
  if (body !== undefined) args.push('--data', JSON.stringify(body));
  const result = spawnSync(exe, args, { encoding: 'utf8', maxBuffer: 20 * 1024 * 1024 });
  if (result.status !== 0) {
    console.error(JSON.stringify({ method, path, status: result.status, stdout: result.stdout, stderr: result.stderr }));
    process.exit(1);
  }
  return result.stdout.trim() ? JSON.parse(result.stdout) : null;
}

const before = api('GET', '/api/session').data;
if (before.some((session) => session.title === title)) {
  console.error(`A session named ${title} already exists; refusing to create a duplicate.`);
  process.exit(1);
}

api('POST', '/api/session', {
  title,
  agent: 'build',
  model,
  location: { directory: dir },
});

const matches = api('GET', '/api/session').data
  .filter((session) => session.title === title)
  .sort((a, b) => b.time.created - a.time.created);
if (matches.length !== 1) {
  console.error(`Expected one new ${title} session, found ${matches.length}.`);
  process.exit(1);
}
const id = matches[0].id;
api('POST', `/api/session/${id}/model`, { model });
const shown = api('GET', `/api/session/${id}`).data;
if (shown.model.providerID !== model.providerID || shown.model.id !== model.id) {
  console.error(JSON.stringify({ id, expected: model, actual: shown.model }));
  process.exit(1);
}
console.log(JSON.stringify({ id, title: shown.title, model: shown.model }));
