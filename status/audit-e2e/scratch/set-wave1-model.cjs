// Set the free Beam model that exists in this build (beam-free is not a valid id).
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const sessions = ['ses_dcac268dbffejZKySgHbKYCmlz', 'ses_dcac267aeffeVsbLZHNGYXiYiP'];

for (const id of sessions) {
  const body = JSON.stringify({
    model: { providerID: 'opencode-go', id: 'beam-contributor', variant: 'high' },
  });
  const result = spawnSync(exe, ['api', 'POST', `/api/session/${id}/model`, '--data', body], { encoding: 'utf8' });
  console.log(id, 'status', result.status, result.stdout.trim(), result.stderr.trim());
  const shown = spawnSync(exe, ['api', 'GET', `/api/session/${id}`], { encoding: 'utf8' });
  const parsed = JSON.parse(shown.stdout);
  console.log(id, 'model', JSON.stringify(parsed.data.model));
}
