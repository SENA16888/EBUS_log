// Runs tests/firestoreRules.emulator.mjs against a local Firestore emulator loaded with firestore.rules.
// Needs Java 11+ and the emulator jar. Set FIRESTORE_EMULATOR_JAR, or install it once with
// `firebase setup:emulators:firestore` (it lands in ~/.cache/firebase/emulators).
// The emulator listens on 127.0.0.1 only and uses the demo project id, so nothing reaches Firebase.
import { spawn } from 'node:child_process';
import { existsSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import net from 'node:net';

const PORT = 14320;
const root = resolve(import.meta.dirname, '..');

function findJar() {
  if (process.env.FIRESTORE_EMULATOR_JAR) return process.env.FIRESTORE_EMULATOR_JAR;
  for (const dir of [join(homedir(), '.cache', 'firebase', 'emulators'), join(root, '.edu-p3.local', 'firebase')]) {
    if (!existsSync(dir)) continue;
    const jar = readdirSync(dir).filter(f => /^cloud-firestore-emulator-v[\d.]+\.jar$/.test(f)).sort().pop();
    if (jar) return join(dir, jar);
  }
  throw new Error('Firestore emulator jar not found. Run `firebase setup:emulators:firestore` or set FIRESTORE_EMULATOR_JAR.');
}

function findJava() {
  const candidates = [
    process.env.JAVA_HOME && join(process.env.JAVA_HOME, 'bin', 'java'),
    'C:/Program Files/Android/Android Studio/jbr/bin/java.exe',
    '/Applications/Android Studio.app/Contents/jbr/Contents/Home/bin/java'
  ].filter(Boolean);
  return candidates.find(p => existsSync(p) || existsSync(`${p}.exe`)) || 'java';
}

const waitForPort = (port, ms) => new Promise((ok, fail) => {
  const deadline = Date.now() + ms;
  const attempt = () => {
    const socket = net.connect(port, '127.0.0.1');
    socket.once('connect', () => { socket.end(); ok(); });
    socket.once('error', () => Date.now() > deadline ? fail(new Error('Emulator did not start')) : setTimeout(attempt, 300));
  };
  attempt();
});

const emulator = spawn(findJava(), [
  '-jar', findJar(), '--host', '127.0.0.1', '--port', String(PORT),
  '--rules', join(root, 'firestore.rules'), '--project_id', 'demo-ebus', '--single_project_mode', 'true'
], { stdio: 'ignore' });

let code = 1;
try {
  await waitForPort(PORT, 30_000);
  const run = spawn(process.execPath, ['--test', join(root, 'tests', 'firestoreRules.emulator.mjs')], {
    stdio: 'inherit', env: { ...process.env, FIRESTORE_EMULATOR_HOST: `127.0.0.1:${PORT}` }
  });
  code = await new Promise(done => run.on('exit', done));
} finally {
  emulator.kill();
}
process.exit(code);
