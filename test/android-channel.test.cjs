const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const test = require('node:test');

const root = path.resolve(__dirname, '..');
const primary = 'com.worklog.app.yandex.test';
const sandbox = 'com.worklog.app.yandex.sandbox';
const original = JSON.parse(fs.readFileSync(path.join(root, 'capacitor.config.json'), 'utf8'));

function fixture(t) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'worklog-channel-'));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.writeFileSync(path.join(dir, 'capacitor.config.json'), JSON.stringify(original));
  return dir;
}

function configure(dir, branch) {
  const env = { ...process.env, GITHUB_OUTPUT: path.join(dir, 'outputs') };
  delete env.WORKLOG_BUILD_BRANCH;
  if (branch !== undefined) env.WORKLOG_BUILD_BRANCH = branch;
  return spawnSync(process.execPath, [path.join(root, 'scripts/configure-android-channel.cjs')], { cwd: dir, env, encoding: 'utf8' });
}

function readConfig(dir) {
  return JSON.parse(fs.readFileSync(path.join(dir, 'capacitor.config.json'), 'utf8'));
}

test('test branch gets a separate Android app, label and artifact with stable repeat configuration', (t) => {
  const dir = fixture(t);
  for (let i = 0; i < 2; i++) {
    const run = configure(dir, 'worklog-ui-test');
    assert.equal(run.status, 0, run.stderr);
    assert.deepEqual(readConfig(dir), { ...original, appId: sandbox, appName: 'Worklog Тест' });
  }
  const outputs = fs.readFileSync(path.join(dir, 'outputs'), 'utf8');
  assert.match(outputs, /app_id=com\.worklog\.app\.yandex\.sandbox/);
  assert.match(outputs, /artifact_name=Worklog-Sandbox-release/);
  assert.doesNotMatch(outputs, /app_id=com\.worklog\.app\.yandex\.test/);
});

test('main branch restores the installed app identity even after a sandbox configuration', (t) => {
  const dir = fixture(t);
  assert.equal(configure(dir, 'worklog-ui-test').status, 0);
  const run = configure(dir, 'main');
  assert.equal(run.status, 0, run.stderr);
  assert.deepEqual(readConfig(dir), { ...original, appId: primary, appName: 'Worklog Yandex Test' });
});

test('unknown or absent branch fails before changing the Android identity', (t) => {
  const dir = fixture(t);
  for (const branch of [undefined, '', 'feature/unknown', '__proto__', 'refs/heads/worklog-ui-test']) {
    const run = configure(dir, branch);
    assert.notEqual(run.status, 0);
    assert.deepEqual(readConfig(dir), original);
    assert.equal(fs.existsSync(path.join(dir, 'outputs')), false);
  }
});

test('channel selection refuses an unknown existing app identity', (t) => {
  const dir = fixture(t);
  const config = { ...original, appId: 'com.other.app' };
  fs.writeFileSync(path.join(dir, 'capacitor.config.json'), JSON.stringify(config));
  assert.notEqual(configure(dir, 'main').status, 0);
  assert.deepEqual(readConfig(dir), config);
});

test('native protected session bridge is staged into the selected sandbox package', (t) => {
  const dir = fixture(t);
  assert.equal(configure(dir, 'worklog-ui-test').status, 0);
  const destination = path.join(dir, 'android/app/src/main/java', ...sandbox.split('.'));
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, 'MainActivity.java'), `package ${sandbox};\nimport com.getcapacitor.BridgeActivity;\npublic class MainActivity extends BridgeActivity {}\n`);
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/stage-android-session.cjs')], { cwd: dir, encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  for (const name of ['MainActivity.java', 'RememberedSessionPlugin.java']) {
    const expected = fs.readFileSync(path.join(root, 'native/android', name), 'utf8').replace(`package ${primary};`, `package ${sandbox};`);
    assert.equal(fs.readFileSync(path.join(destination, name), 'utf8'), expected);
  }
  assert.equal(fs.existsSync(path.join(dir, 'android/app/src/main/java', ...primary.split('.'))), false);
});

test('native staging rejects a generated Activity for a different app package', (t) => {
  const dir = fixture(t);
  assert.equal(configure(dir, 'worklog-ui-test').status, 0);
  const destination = path.join(dir, 'android/app/src/main/java', ...sandbox.split('.'));
  fs.mkdirSync(destination, { recursive: true });
  fs.writeFileSync(path.join(destination, 'MainActivity.java'), `package ${primary};\npublic class MainActivity extends BridgeActivity {}`);
  const run = spawnSync(process.execPath, [path.join(root, 'scripts/stage-android-session.cjs')], { cwd: dir, encoding: 'utf8' });
  assert.notEqual(run.status, 0);
  assert.equal(fs.existsSync(path.join(destination, 'RememberedSessionPlugin.java')), false);
});
