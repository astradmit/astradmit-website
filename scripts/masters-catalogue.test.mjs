import test from 'node:test';
import assert from 'node:assert/strict';
import {createMastersCatalogue} from './masters-catalogue.mjs';

const award = (slug, id, name, universities) => `<details class="award-card" id="${slug}-degree-${id}"><summary><span>${name}</span><span class="award-meta">99 <span class="award-small">universities</span></span></summary><div><table><tbody>${universities.map(u=>`<tr><td>${u}</td><td>Format</td></tr>`).join('')}</tbody></table></div></details>`;
const guide = (slug, cards, examples = 1) => ({
  slug, title:'Guide '+slug, rel:slug+'.md',
  body:cards.join('')+`<section data-nav="university-comparison"><table><tbody>${'<tr><td>University</td></tr>'.repeat(examples)}</tbody></table></section>`
});
const domains = [{id:'mim',label:'Management',icon:'M1 1h3',guides:[{slug:'mim',label:'MiM'},{slug:'draft-mim',label:'Unpublished guide'}]},
  {id:'fin',label:'Finance',icon:'M1 1h4',guides:[{slug:'fin',label:'Finance'}]}];
const homepage = '<strong data-master-count="domains">13</strong><strong data-master-count="guides">29</strong><strong data-master-count="degrees">197</strong>';
const mim = guide('mim',[award('mim','master','Master in Management',['HEC Paris','London &amp; School'])],2);
test('counts only published guides and active domains; produces static links and counts',()=>{
  const c=createMastersCatalogue(domains,[mim]);
  assert.deepEqual(c.count,{domains:1,guides:1,degrees:1});
  assert.match(c.homepage(homepage),/data-master-count="degrees">1/);
  const e=c.render('{{MASTERS_DOMAINS}}:{{MASTERS_GUIDES}}:{{MASTERS_DEGREES}}<!--MASTERS:FAMILIES--><!--MASTERS:GUIDE-CARDS--><!--MASTERS:DOMAIN-CARDS-->');
  assert.match(e,/^1:1:1/);
  assert.match(e,/mim.html#mim-degree-master/);
  assert.match(e,/hec paris; london &amp; school/);
  assert.match(e,/2 university examples/);
  assert.doesNotMatch(e,/draft-mim|family-fin|\{\{MASTERS_|<!--MASTERS:/);
  assert.match(c.posts.get('mim').body,/award-meta">2 <span class="award-small">universities/);
});
test('adding university to an existing degree does not increment degree count',()=>{
  const c=createMastersCatalogue(domains,[guide('mim',[award('mim','master','Master in Management',['A','B','C'])])]);
  assert.equal(c.count.degrees,1);
  assert.match(c.render('<!--MASTERS:FAMILIES-->'),/class="count">3 /);
});
test('adding an award-card increments degree options; publishing a mapped guide increments guides and domain',()=>{
  const newMim=guide('mim',[award('mim','master','Master in Management',['A']),award('mim','msc','MSc Management',['C'])]);
  let c=createMastersCatalogue(domains,[newMim]);
  assert.deepEqual(c.count,{domains:1,guides:1,degrees:2});
  assert.match(c.render('<!--MASTERS:FAMILIES-->'),/mim.html#mim-degree-msc/);
  c=createMastersCatalogue(domains,[newMim,guide('fin',[award('fin','msc','MSc Finance',['D'])])]);
  assert.deepEqual(c.count,{domains:2,guides:2,degrees:3});
});
test('rejects a published guide with no mapping, duplicates, or missing anchors instead of silently undercounting',()=>{
  assert.throws(()=>createMastersCatalogue(domains,[guide('other',[award('other','a','Other',['A'])])]),/Map each published/);
  assert.throws(()=>createMastersCatalogue(domains,[guide('mim',[award('mim','a','One',['A']),award('mim','a','Two',['B'])])]),/duplicate degree card/);
  assert.throws(()=>createMastersCatalogue([...domains,{id:'a',label:'A',icon:'M1',guides:[{slug:'mim',label:'MiM'}]}],[mim]),/duplicate programme-guide mapping/);
  assert.throws(()=>createMastersCatalogue(domains,[mim]).homepage('<strong>1</strong>'),/data-master-count/);
});

test('counts the same degree title once across domains, preserving separate guide links and search keys',()=>{
  const first=guide('mim',[award('mim','master','MSc Management',['A'])]);
  const second=guide('fin',[award('fin','master','MSc  MANAGEMENT',['B'])]);
  const c=createMastersCatalogue(domains,[first,second]);
  assert.deepEqual(c.count,{domains:2,guides:2,degrees:1});
  const result=c.render('<!--MASTERS:FAMILIES-->');
  assert.equal([...result.matchAll(/data-degree-key="msc management"/g)].length,2);
  assert.match(result,/mim.html#mim-degree-master/);
  assert.match(result,/fin.html#fin-degree-master/);
});
