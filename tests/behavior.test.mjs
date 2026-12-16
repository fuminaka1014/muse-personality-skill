import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync, readdirSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {readProfiles,collect,plan,decide,respond,learn} from '../scripts/personality.mjs';

const read = path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');
const profiles = readProfiles(read('SKILL.md'));
const workshop = JSON.parse(read('examples/workshop.json'));
const research = JSON.parse(read('examples/research.json'));
const [nagi,haru,rei,kohaku,sumire,sora,tsuki,ao] = profiles;
const run = (p,patch={},pref={})=>decide(p,{...workshop,...patch},pref);
test('口調、読み上げ本文、励ましを変え、日時と条件を保持',()=>{
  const message='明日14時、東口に3人集合。雨なら改札内。';
  const result=profiles.map(p=>respond(p,{message}));
  for (const key of ['text','speech']) {
    assert.equal(new Set(result.map(r=>r[key])).size,8);
    assert(result.every(r=>r[key].includes(message)));
  }
  assert(result.every(r=>r.text!==r.speech));
  const tired=profiles.map(p=>respond(p,{message,tired:true}).text);
  assert.equal(new Set(tired).size,8);
  assert.match(tired[0],/ひと息/);
  assert.match(tired[6],/ここまで/);
  for (const p of profiles) assert.deepEqual(respond(p,{message,serious:true,tired:true}),{text:message,speech:message});
});
test('検索語と抽出箇所が変わり、否定表現と行番号を保存',()=>{
  const hits=profiles.map(p=>collect(plan(p,research),research.documents));
  assert.equal(new Set(profiles.map(p=>plan(p,research).queries[0])).size,8);
  assert.deepEqual(hits[0][0],{axis:'快適さ',source:'試行アンケート',line:1,quote:'会場は静かではなかった。'});
  assert.deepEqual(hits.map(h=>h[0].axis),profiles.map(p=>p.first));
  assert(!hits[2].some(h=>h.source==='試行アンケート'));
  assert.equal(hits[2][0].line,2);
  assert.deepEqual(collect(plan(rei,research),[{source:'更新',text:'不明'}]),[]);
});
test('同じ資料から選択・作業・提案が変わる',()=>{
  const results=profiles.map(p=>run(p));
  assert.deepEqual(results.map(x=>x.selected),[0,1,1,0,0,2,1,2].map(i=>workshop.options[i].name));
  assert.equal(new Set(results.map(x=>JSON.stringify(x.work))).size,8);
  assert.equal(new Set(results.map(x=>x.suggestion)).size,8);
  assert(results.every(x=>x.suggestion && x.text.includes(x.suggestion)));
  assert.deepEqual(run(tsuki).work[0].body,['録画を開く','確認問題に答える']);
  assert.equal(run(rei).work[0].body[1][1],workshop.options[1].facts.確実性.quote);
  assert(run(nagi).work[0].body.includes('ここで一度休む'));
  assert.match(run(ao).work[0].body[0],/見本を持ち帰る/);
  assert.match(run(haru).work[0].body[1],/録画を開く/);
  assert.match(run(kohaku).work[0].body[1],/二人組/);
  assert.match(run(sumire).work[0].body[0],/どちら/);
  assert.match(run(sora).work[0].body[0],/製品ができる背景/);
});
test('必須条件、同順位、根拠不足、本人の指示を優先',()=>{
  for(const p of profiles){
    const r=run(p,{priority:'発見'});
    assert.equal(r.selected,'現場見学');
    assert.deepEqual(r.held,['新しいオンライン講座']);
    assert.deepEqual(r.excluded,['終日合宿']);
    for(const flag of ['urgent','serious','only']) assert.equal(run(p,{[flag]:true}).suggestion,null);
  }
  const options=workshop.options.slice(3);
  assert(!run(rei,{options}).work);
  const clone=structuredClone(workshop.options[1]);
  clone.name='同内容';
  assert.equal(run(rei,{options:[clone,workshop.options[1]]}).selected,null);
  clone.facts.確実性.value=-1;
  assert.equal(run(rei,{options:[clone,workshop.options[0]]}).selected,'ペアで練習');
  delete clone.facts.確実性.source;
  assert.throws(()=>run(rei,{options:[clone]}));
  assert.equal(run(rei,{suggest:true},{suggest:false}).suggestion!==null,true);
});
test('実ファイルに対する抽出結果は資料の追加・削除に追随',()=>{
  const docs=['README.md','SKILL.md','DESIGN.md'].map(source=>({source,text:read(source)}));
  const a=collect(plan(rei,research),docs);
  const b=collect(plan(sora,research),docs);
  assert(a.length && b.length && a[0].quote!==b[0].quote);
  for(const hit of [...a,...b]) assert.equal(read(hit.source).split('\n')[hit.line-1].trim(),hit.quote);
});
test('別プロセスで保存・成長・限定適用・訂正・消去。無許可なら書き込まない',t=>{
  const root=mkdtempSync(join(tmpdir(),'muse-memory-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const scope={owner:'user-a',topic:'研修'};
  function call(q,fail=false){
    const r=spawnSync(process.execPath,['scripts/muse.mjs'],{input:JSON.stringify({...scope,...q}),encoding:'utf8',env:{...process.env,XDG_STATE_HOME:root}});
    if(fail){assert.notEqual(r.status,0);return;}
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  }
  const event={op:'feedback',event:{priority:'快適さ',helped:true,suggest:false}};
  call(event,true);
  assert.deepEqual(readdirSync(root),[]);
  assert.equal(call(workshop).selected,'録画と確認問題');
  assert.deepEqual(readdirSync(root),[]);
  call({...event,consent:true});
  const first=call(workshop);
  assert.equal(first.selected,'ペアで練習');
  assert.equal(first.suggestion,null);
  assert.equal(first.policy.habit,'前回好評');
  assert.equal(call(researchWith('レイ')).passages[0].axis,'快適さ');
  function researchWith(persona){return {...research,persona};}
  call({...event,consent:true});
  assert.match(call(workshop).work[0].checkpoint,/落ち着いて/);
  assert.equal(call({...workshop,priority:'発見'}).selected,'現場見学');
  assert.equal(call(workshop).selected,'ペアで練習');
  for (const patch of [{topic:'旅行'},{owner:'user-b'}]) assert.equal(call({...workshop,...patch}).selected,'録画と確認問題');
  const dir=join(root,'muse-personality-skill');
  const path=join(dir,readdirSync(dir)[0]);
  assert.equal(statSync(path).mode & 0o777,0o600);
  assert.deepEqual(JSON.parse(readFileSync(path,'utf8')),{priority:'快適さ',suggest:false,successes:2});
  call({op:'feedback',consent:true,event:{priority:'発見',suggest:true}});
  assert.equal(call(workshop).selected,'現場見学');
  assert(call(workshop).suggestion);
  assert.equal(call({op:'show'}).successes,0);
  const reset={op:'forget',consent:true};
  const request=call(reset);
  assert.equal(request.status,'needs_confirmation');
  assert.equal(call({op:'show'}).priority,'発見');
  assert.equal(call({...reset,action:'cancel'}).status,'cancelled');
  assert.equal(call({...reset,action:'confirm',token:request.token}).status,'invalid');
  assert.equal(call({op:'show'}).priority,'発見');
  const {token}=call(reset);
  assert.equal(call({...reset,action:'confirm',token}).status,'deleted');
  assert.deepEqual(readdirSync(dir),[]);
  assert.equal(call(workshop).selected,'録画と確認問題');
});
test('役立った具体策は本人が選んだ分野で再利用し、一時指定と訂正を尊重',()=>{
  const routine='最初にペアで一度練習';
  const pref=learn({}, {priority:'快適さ',helped:true,routine});
  assert.equal(run(rei,{},pref).work[0].previousSuccess,routine);
  assert.match(run(rei,{},pref).speech,/最初にペアで一度練習/);
  for(const patch of [{urgent:true},{priority:'発見'},{serious:true},{only:true}]) {
    assert(!JSON.stringify(run(rei,patch,pref)).includes(routine));
  }
  assert(!learn(pref,{priority:'配慮'}).routine);
  assert(!learn(pref,{routine:''}).routine);
  assert.throws(()=>learn(pref,{routine:'無断で保存'}));
  assert.throws(()=>learn(pref,{helped:true,routine:'行1\n行2'}));
});
