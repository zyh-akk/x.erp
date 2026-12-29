// Prefer a real Git archive. For a history-free checkout, accept only the exact
// runtime files verified against the revision pinned in legacy-hashes.json.
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {spawnSync} from 'node:child_process';
import assert from 'node:assert/strict';

const root=path.resolve(import.meta.dirname,'../..');
const manifests=JSON.parse(fs.readFileSync(new URL('./legacy-hashes.json',import.meta.url),'utf8'));
function revision(prefix){
  const matches=Object.keys(manifests).filter(k=>k.startsWith(prefix));
  assert.equal(matches.length,1,'Unknown or ambiguous legacy revision');
  return matches[0];
}
export function hasSource(prefix){
  const sha=revision(prefix);
  return spawnSync('git',['cat-file','-e',sha+':src/server.js'],{cwd:root}).status===0 ||
    !!process.env.XERP_LEGACY_ROOT;
}
export function extractCommitSrc(prefix,dest){
  const sha=revision(prefix);
  if(spawnSync('git',['cat-file','-e',sha+':src/server.js'],{cwd:root}).status===0){
    const tar=spawnSync('git',['archive',sha,'src'],{cwd:root,maxBuffer:64*1024*1024});
    assert.equal(tar.status,0,'git archive '+sha+' failed');
    assert.equal(spawnSync('tar',['-xf','-','-C',dest],{input:tar.stdout}).status,0);
  }else{
    assert.ok(process.env.XERP_LEGACY_ROOT,'Missing Git history or verified legacy directory');
    const target=path.join(dest,'src');
    fs.mkdirSync(target,{recursive:true});
    const files=manifests[sha];
    assert.ok(files['server.js'] && files['accounting.js']);
    for(const [file,digest] of Object.entries(files)){
      assert.equal(path.basename(file),file);
      const bytes=fs.readFileSync(path.join(process.env.XERP_LEGACY_ROOT,sha,'src',file));
      assert.equal(createHash('sha256').update(bytes).digest('hex'),digest,sha+'/'+file);
      fs.writeFileSync(path.join(target,file),bytes,{flag:'wx'});
    }
  }
  return path.join(dest,'src/server.js');
}
