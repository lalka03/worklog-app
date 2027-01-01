const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const os=require('node:os');
const {spawnSync}=require('node:child_process');

test('function ZIP includes profile-v2 validator and only reviewed runtime sources',t=>{
  const dir=fs.mkdtempSync(path.join(os.tmpdir(),'worklog-function-'));t.after(()=>fs.rmSync(dir,{recursive:true,force:true}));
  const zip=path.join(dir,'function.zip');
  const build=spawnSync('python3',['scripts/package-backend.py',zip],{encoding:'utf8'});
  assert.equal(build.status,0,build.stderr);
  const inspect=spawnSync('python3',['-c','import json,sys,zipfile; z=zipfile.ZipFile(sys.argv[1]); print(json.dumps(sorted(z.namelist()))); assert "valid_profile" in z.read("backend/work_profile.py").decode(); assert z.read("index.py").decode().strip()=="from backend.index import handler"',zip],{encoding:'utf8'});
  assert.equal(inspect.status,0,inspect.stderr);
  assert.deepEqual(JSON.parse(inspect.stdout),['backend/__init__.py','backend/index.py','backend/security.py','backend/service.py','backend/store.py','backend/work_profile.py','index.py','requirements.txt']);
});
