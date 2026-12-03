// Wave-1 watchdog: notify the orchestrator once when a report is complete or a worker fails.
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');

const exe = 'C:/Users/Manisha/AppData/Roaming/npm/node_modules/@opencode/cli/bin/opencode.exe';
const me = 'ses_dcfbbb7edffe16mgg80d4sf5lK';
const root = 'C:/Users/Manisha/OneDrive/Desktop/ITRBridge/ITRBridge';
const statePath = `${root}/status/audit-e2e/scratch/watch-state.json`;
const state = fs.existsSync(statePath) ? JSON.parse(fs.readFileSync(statePath, 'utf8')) : {};
const profiles = [
  { id: 'P1.1', session: 'ses_dcac268dbffejZKySgHbKYCmlz' },
  { id: 'P1.2', session: 'ses_dcac267aeffeVsbLZHNGYXiYiP' },
];

function completeReport(path) {
  if (!fs.existsSync(path)) return null;
  const text = fs.readFileSync(path, 'utf8');
  if (text.includes('<PROFILE ID>')) return null;
  const line = text.split(/\r?\n/).find((row) => /^-\s*Result:\s*`(filed|refused|blocked)`\s*$/i.test(row.trim()));
  if (line === undefined) return null;
  return /`(filed|refused|blocked)`/i.exec(line)[1].toLowerCase();
}

const notes = [];
for (const profile of profiles) {
  if (state[profile.id] !== undefined) continue;
  const verdict = completeReport(`${root}/status/audit-e2e/${profile.id}/report.md`);
  let outcome = null;
  const result = spawnSync(exe, ['api', 'GET', `/api/session/${profile.session}`], { encoding: 'utf8' });
  try {
    outcome = JSON.parse(result.stdout).data.outcome ?? null;
  } catch {
    outcome = null;
  }
  if (verdict !== null) {
    notes.push(`${profile.id}: report.md has verdict "${verdict}". Read it, then close this worker.`);
    state[profile.id] = { notified: 'report', verdict };
  } else if (outcome === 'failed') {
    notes.push(`${profile.id}: session outcome failed and no complete report yet. Check the session for the exact error and screenshot.`);
    state[profile.id] = { notified: 'failed' };
  }
}

if (notes.length > 0) {
  fs.writeFileSync(statePath, JSON.stringify(state, null, 1));
  spawnSync(exe, ['api', 'POST', `/api/session/${me}/prompt`, '--data', JSON.stringify({ text: notes.join('\n') })], {
    encoding: 'utf8',
  });
}
