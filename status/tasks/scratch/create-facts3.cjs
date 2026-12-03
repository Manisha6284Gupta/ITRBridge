// Create the FACTS-3 worker session.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const body = JSON.stringify({
  title: 'FACTS-3 worker',
  agent: 'build',
  model: { providerID: 'opencode-go', id: 'deepseek-v4.1-flash' },
  location: { directory: 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge' },
});
const result = spawnSync(exe, ['api', 'POST', '/api/session', '--data', body], { encoding: 'utf8' });
console.log(result.stdout);
if (result.stderr) console.log('stderr', result.stderr);
