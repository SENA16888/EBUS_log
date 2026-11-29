import {test} from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,writeFileSync,rmSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {albums} from '../server/education/pilot.mjs';

test('migration CLI defaults to dry-run, local apply is idempotent and input links survive',()=>{
 const folder=mkdtempSync(join(tmpdir(),'edu-import-'));
 try{
   const file=join(folder,'albums.json'), database=join(folder,'catalog.sqlite');
   writeFileSync(file,JSON.stringify(albums));
   const run=(...args)=>JSON.parse(execFileSync(process.execPath,['scripts/edu-migrate.mjs',file,...args],{encoding:'utf8',stdio:['ignore','pipe','pipe']}));
   const dry=run();assert.equal(dry.created,5);assert(!existsSync(database));
   const first=run('--apply-local',database),second=run('--apply-local',database);
   assert.equal(first.sha256,dry.sha256);assert.equal(first.mapped,3);assert.equal(second.skipped,5);assert.equal(second.created,0);
   const extra=[...albums,{id:'more',name:'Mới',themes:[]}];
   writeFileSync(file,JSON.stringify(extra));
   assert.equal(run('--compare-local',database).created,1);
   const delta=run('--apply-local',database);
   assert.equal(delta.created,1);assert(existsSync(delta.backupFile));
   assert.equal(run('--compare-local',delta.backupFile).created,1);
 }finally{rmSync(folder,{recursive:true,force:true});}
});
