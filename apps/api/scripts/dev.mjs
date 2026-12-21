// Dev runner: TypeScript in watch mode plus Node's own watcher on the build output.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';

const envFile = new URL('../../../.env', import.meta.url);
const tsc = spawn('pnpm', ['exec', 'tsc', '-p', 'tsconfig.build.json', '--watch', '--preserveWatchOutput'], { stdio: 'inherit', shell: true });
const nodeArgs = ['--watch', '--enable-source-maps'];
if (existsSync(envFile)) nodeArgs.push(`--env-file=${envFile.pathname.replace(/^\/([A-Za-z]:)/, '$1')}`);
setTimeout(() => {
  const app = spawn(process.execPath, [...nodeArgs, 'dist/main.js'], { stdio: 'inherit' });
  const stop = () => { tsc.kill(); app.kill(); process.exit(0); };
  process.on('SIGINT', stop);
  process.on('SIGTERM', stop);
}, 6000);
