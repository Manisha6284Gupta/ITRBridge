// Create a fresh opencode session for the FORM-1 worker.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const body = JSON.stringify({
  directory: 'C:\\Users\\Manisha\\OneDrive\\Desktop\\ITRBridge\\ITRBridge',
  title: 'FORM-1 worker',
});
const result = spawnSync(exe, ['api', 'POST', '/api/session', '--data', body], { encoding: 'utf8' });
console.log('status', result.status);
console.log(result.stdout);
if (result.stderr) console.log('stderr', result.stderr);
