const fs = require('node:fs');

const channels = {
  main: {
    appId: 'com.worklog.app.yandex.test',
    appName: 'Worklog Yandex Test',
    artifact: 'WorklogYandexTest-release',
  },
  'worklog-ui-test': {
    appId: 'com.worklog.app.yandex.sandbox',
    appName: 'Worklog Тест',
    artifact: 'Worklog-Sandbox-release',
  },
};

const branch = process.env.WORKLOG_BUILD_BRANCH;
if (!Object.hasOwn(channels, branch ?? '')) {
  throw new Error('WORKLOG_BUILD_BRANCH must be main or worklog-ui-test');
}
const config = JSON.parse(fs.readFileSync('capacitor.config.json', 'utf8'));
if (!Object.values(channels).some((channel) => channel.appId === config.appId)) {
  throw new Error('Refusing to overwrite an unknown Android application identity');
}
const channel = channels[branch];
config.appId = channel.appId;
config.appName = channel.appName;
fs.writeFileSync('capacitor.config.json', JSON.stringify(config, null, 2) + '\n');
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT,
    `app_id=${channel.appId}\napp_name=${channel.appName}\nartifact_name=${channel.artifact}\n`);
}
console.log(JSON.stringify({ branch, ...channel }));
