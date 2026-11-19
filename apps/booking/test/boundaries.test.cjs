const assert=require('node:assert/strict');
const {test}=require('node:test');
const fs=require('node:fs');
const path=require('node:path');
function files(dir){return fs.readdirSync(dir,{withFileTypes:true}).flatMap(e=>e.isDirectory()?(e.name==='generated'?[]:files(path.join(dir,e.name))):[path.join(dir,e.name)]);}
test('source imports stay inside this service',()=>{
  const root=path.resolve('src');
  for(const file of files(root).filter(p=>p.endsWith('.ts'))){
    const source=fs.readFileSync(file,'utf8');
    for(const match of source.matchAll(/from\s+['"](\.[^'"]+)['"]/g)){
      const target=path.resolve(path.dirname(file),match[1]);
      assert.ok(target.startsWith(root+path.sep),file+' imports outside the service: '+match[1]);
    }
  }
});
