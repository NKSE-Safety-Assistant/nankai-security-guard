const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const content=require('../lib/campus-content');
const root=path.join(__dirname,'..');
test('official content seed has valid unique records and source links',()=>{
  const {items,verifiedAt}=content.readSeed();
  assert.ok(items.length>=50);assert.equal(new Set(items.map(x=>x.id)).size,items.length);assert.equal(new Set(items.map(x=>x.sourceUrl)).size,items.length);
  for(const x of items){assert.match(x.publishedAt,/^\d{4}-\d{2}-\d{2}$/);assert.ok(x.publishedAt<=verifiedAt);assert.ok(x.title&&x.summary&&x.sourceName);assert.ok(['治安','政保','交通','消防'].includes(x.category));assert.ok(['news','activity'].includes(x.kind));assert.match(x.sourceUrl,/^https:\/\/[a-z0-9-]+\.nankai\.edu\.cn\//);if(x.eventDate)assert.ok(x.eventDate<=verifiedAt);if(x.kind==='activity')assert.ok(['已结束','待核实'].includes(x.status));}
  assert.ok(items.some(x=>x.kind==='news'));assert.ok(items.some(x=>x.kind==='activity'));
});
test('SQL initialization is additive and seed matches public export',()=>{
  let sql;content.initialize({mysqlEnabled:()=>true,mysqlExec:s=>sql=s});assert.match(sql,/CREATE TABLE IF NOT EXISTS campus_safety_content/);assert.match(sql,/INSERT IGNORE INTO campus_safety_content/);assert.doesNotMatch(sql,/\b(?:DROP|TRUNCATE|DELETE)\s/i);
  assert.equal(sql,fs.readFileSync(path.join(root,'database/campus_safety_content_seed.sql'),'utf8'));
});
test('JSON mode reads seed, MySQL mode reads persisted records',()=>{
  const json=content.read({mysqlEnabled:()=>false});assert.equal(json.mode,'json');assert.equal(json.items.length,content.readSeed().items.length);
  const sample={...json.items[0],verifiedAt:json.verifiedAt};const db=content.read({mysqlEnabled:()=>true,mysqlExec:()=>JSON.stringify(sample)+'\n'});assert.equal(db.mode,'mysql');assert.deepEqual(db.items,[sample]);
});
test('news pages use new renderer and unrelated hidden features remain hidden',()=>{
 for(const file of ['index.html','news.html','activity.html','tasks.html','profile.html']){const html=fs.readFileSync(path.join(root,file),'utf8');assert.doesNotMatch(html,/data-feature-hidden="news"/);assert.match(html,/data-feature-hidden="future"/);assert.match(html,/data-feature-hidden="exam"/);if(file==='news.html'||file==='activity.html'){assert.match(html,/campus-content\.js/);assert.doesNotMatch(html,/student-features\.js/);}}
});
