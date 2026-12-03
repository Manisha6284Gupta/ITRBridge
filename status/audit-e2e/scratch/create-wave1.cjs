// Create the two wave-1 e2e worker sessions.
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const dir = 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge';

function create(title) {
  const body = JSON.stringify({
    title,
    agent: 'build',
    model: { providerID: 'opencode-go', id: 'beam-free' },
    location: { directory: dir },
  });
  const result = spawnSync(exe, ['api', 'POST', '/api/session', '--data', body], { encoding: 'utf8' });
  if (result.status !== 0) {
    console.log(title, 'failed', result.status, result.stdout, result.stderr);
    process.exit(1);
  }
  const parsed = JSON.parse(result.stdout);
  console.log(title, parsed.data.id);
}

create('e2e-p1.1');
create('e2e-p1.2');
