const fs = require('node:fs');
const path = require('node:path');
const config = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
const templateAppId = 'com.worklog.app.yandex.test';
const allowedAppIds = [templateAppId, 'com.worklog.app.yandex.sandbox'];
const appId = config.appId;
if (!allowedAppIds.includes(appId)) throw new Error('Unexpected Worklog pilot app ID');
const destination = path.join('android/app/src/main/java', ...appId.split('.'));
const activity = path.join(destination, 'MainActivity.java');
const template = fs.readFileSync(activity, 'utf8');
if (!template.includes(`package ${appId};`) || !template.includes('extends BridgeActivity')) {
  throw new Error('Unexpected generated MainActivity');
}
for (const name of ['MainActivity.java', 'RememberedSessionPlugin.java']) {
  const source = fs.readFileSync(path.join(__dirname, '..', 'native', 'android', name), 'utf8');
  if (!source.startsWith(`package ${templateAppId};`)) throw new Error('Unexpected native package template');
  fs.writeFileSync(path.join(destination, name), source.replace(`package ${templateAppId};`, `package ${appId};`));
}
