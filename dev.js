const { spawn } = require('node:child_process');
const path = require('node:path');

const rootDir = __dirname;
const isWin = process.platform === 'win32';

function startProcess(subdir) {
  const cwd = path.join(rootDir, subdir);
  if (isWin) {
    return spawn('cmd.exe', ['/c', 'npm.cmd', 'run', 'dev'], {
      cwd,
      stdio: 'inherit',
    });
  }
  return spawn('npm', ['run', 'dev'], {
    cwd,
    stdio: 'inherit',
  });
}

const server = startProcess('server');
const client = startProcess('client');

function shutdown() {
  server.kill();
  client.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

server.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`Backend server exited with code ${code}`);
  }
});

client.on('exit', (code) => {
  if (code !== null && code !== 0) {
    console.error(`Frontend client exited with code ${code}`);
  }
});
