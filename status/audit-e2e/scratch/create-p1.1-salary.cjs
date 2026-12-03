// Create the single clean P1.1 audit worker with its model set at creation.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const dir = 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge';
const model = { providerID: 'deploy', id: 'glm-5.3-flash' };

function api(method, path, body) {
  const args = ['api', method, path];
  if (body !== undefined) args.push('--data', JSON.stringify(body));
  const result = spawnSync(exe, args, { encoding: 'utf8' });
  if (result.status !== 0) {
    console.error(JSON.stringify({ method, path, status: result.status, stdout: result.stdout, stderr: result.stderr }));
    process.exit(1);
  }
  return JSON.parse(result.stdout);
}

const created = api('POST', '/api/session', {
  title: 'e2e-p1.1-salary',
  agent: 'build',
  model,
  location: { directory: dir },
});
const id = created.data.id;
const set = api('POST', `/api/session/${id}/model`, { model });
const shown = api('GET', `/api/session/${id}`);
console.log(JSON.stringify({ id, set: set.data, model: shown.data.model, title: shown.data.title }));
