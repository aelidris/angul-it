import { spawn } from 'node:child_process';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '..');
const options = { cwd: root, stdio: 'inherit' };
const processes = [
  spawn(process.execPath, ['server/index.mjs', '--api-only'], {
    ...options, env: { ...process.env, PORT: '4300', HOST: '127.0.0.1' },
  }),
  spawn(process.execPath, ['node_modules/@angular/cli/bin/ng.js', 'serve', ...process.argv.slice(2)], options),
];

function stop(code) {
  process.exitCode = code;
  for (const child of processes) child.kill();
}

for (const child of processes) {
  child.on('error', error => {
    console.error(error.message);
    stop(1);
  });
  child.on('exit', code => stop(process.exitCode ?? code ?? 1));
}

process.on('SIGINT', () => stop(130));
process.on('SIGTERM', () => stop(143));
