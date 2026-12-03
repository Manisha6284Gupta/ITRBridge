// Switch the FORM-1 worker to the working paid model, then keep the same session.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const id = 'ses_dceb9da13ffe7vMouWX9wKBOZz';
const body = JSON.stringify({ model: { providerID: 'opencode-go', id: 'deepseek-v4.1-flash', variant: 'high' } });
const result = spawnSync(exe, ['api', 'POST', `/api/session/${id}/model`, '--data', body], { encoding: 'utf8' });
console.log('status', result.status);
console.log(result.stdout);
if (result.stderr) console.log('stderr', result.stderr);
