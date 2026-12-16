import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {setupStep,stable} from '../scripts/language.mjs';
const source=readFileSync('SKILL.md','utf8');
const ask=(answers,lang='ja')=>setupStep(lang,source,answers);
const profiles=['聞き上手','応援団長','参謀','発明家','気配り上手','探検家','職人','語り部'];
test('診断の5問を一問ずつ表示、8つの候補に到達し決定するまで反映しない',()=>{
  for(const [i,digits] of ['22134','53535','21422','45454','32322','43453','11212','33244'].entries()){
    const a=[1];
    for(const n of digits){
      const q=ask(a);
      assert.deepEqual(q.choices,['1','2','3','4','5']);
      assert.equal(q.text.match(/\d\/5/g).length,1);
      assert(!q.config);
      a.push(Number(n));
    }
    assert.equal(ask(a).key,'match');
    assert(ask(a).text.includes(profiles[i]));
    a.push(1,1,1,1,1);
    assert.equal(ask(a).key,'review');
    assert.equal(ask([...a,2]).config,undefined);
    const {config}=ask([...a,1]);
    assert.equal(config.persona,profiles[i]);
    assert.equal(config.growth,false);
    assert.equal(Object.values(config.settings).join(''),digits);
    assert.equal(config.settings.address,undefined);
  }
});
test('手動選択、再選択、範囲外、全角数字、任意の呼び名、日英中',()=>{
  assert.equal(stable('案内人'),'気配り上手');
  assert(ask([2,9]).invalid);
  assert(ask([1,0]).invalid);
  assert.equal(ask([1,6]).key,'energy');
  for(const lang of ['ja','en','zh']){
    const a=['２',5,'default',2,4,3,1,2,2,2];
    assert.equal(ask(a,lang).key,'nickname');
    const result=ask([...a,'テスト',2,1],lang);
    assert.equal(stable(result.config.persona),'気配り上手');
    assert.equal(result.config.settings.address,'テスト');
    assert.equal(result.config.settings.energy,3);
    assert(result.config.growth);
    const swapped=ask([1,1,2,3,4,5,2,6,1,1,1,1,1],lang);
    assert.equal(stable(swapped.config.persona),'探検家');
    assert.equal(swapped.config.settings.distance,5);
  }
});
test('同梱コマンドで診断を開始し一問ずつ進行',()=>{
  for(const [answers,key] of [[[],'route'],[[1],'energy'],[[2],'style'],[[2,1,4],'humor']]){
    const input=JSON.stringify({op:'setup',answers});
    assert.equal(JSON.parse(execFileSync(process.execPath,['scripts/muse.mjs'],{input})).key,key);
  }
});
