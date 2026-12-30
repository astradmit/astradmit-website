// Exercise the production search event handlers without a browser dependency.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const script = fs.readFileSync(new URL('../site/assets/js/masters.js', import.meta.url), 'utf8');
function el(data = {}, children = {}) {
  const events = new Map();
  return {
    dataset: data, hidden:false, open:false, value:'', textContent:'',
    querySelectorAll(sel) { return children[sel] || []; },
    querySelector(sel) { return this.querySelectorAll(sel)[0] || null; },
    addEventListener(name, fn) { events.set(name, fn); },
    fire(name) { events.get(name)?.(); }, focus() {}
  };
}
function run(nodes) {
  const document = el({}, nodes);
  document.readyState = 'loading';
  const window = {addEventListener() {}};
  vm.runInNewContext(script, {document, window, location:{hash:''}});
}
test('course search counts matching distinct degree keys, keeps both pathway links and clears', () => {
  const a = el({degreeKey:'msc management',search:'msc management university a france'});
  const b = el({degreeKey:'msc management',search:'msc management university b italy'});
  const c = el({degreeKey:'msc sport management',search:'msc sport management university c uk'});
  const pathA = el({}, {'.course-link':[a,c]});
  const pathB = el({}, {'.course-link':[b]});
  const families = [el({}, {'.pathway':[pathA]}), el({}, {'.pathway':[pathB]})];
  const search = el(), clear = el(), status = el(), toggle = el();
  run({'#course-search':[search], '#course-clear':[clear], '#course-status':[status],
    '#toggle-families':[toggle], '.family':families});
  search.value = 'msc management'; search.fire('input');
  assert.equal(status.textContent, '2 domains · 2 distinct degree titles');
  search.value = 'msc management university b'; search.fire('input');
  assert.equal(status.textContent, '1 domain · 1 distinct degree title');
  assert.equal(a.hidden,true); assert.equal(b.hidden,false); assert.equal(c.hidden,true);
  search.value = 'no match'; search.fire('input');
  assert.match(status.textContent,/0 domains · 0 distinct degree titles/);
  clear.fire('click');
  assert.equal(status.textContent,'2 domains · 2 distinct degree titles');
  assert.ok(families.every(f=>!f.hidden&&!f.open));
  toggle.fire('click'); assert.ok(families.every(f=>f.open));
});
test('guide directory search matches multiple words and clears', () => {
  const a=el({search:'human resources organisational behaviour people analytics'});
  const b=el({search:'digital transformation ai strategy'});
  const search=el(),status=el(),clear=el();
  run({'#guide-search':[search], '#guide-clear':[clear], '#guide-status':[status], '.guide-index-card':[a,b]});
  search.value='people analytics';search.fire('input');
  assert.equal(status.textContent,'1 guide');assert.ok(!a.hidden&&b.hidden);
  clear.fire('click');assert.equal(status.textContent,'2 guides');
  assert.ok(!a.hidden&&!b.hidden);
});
