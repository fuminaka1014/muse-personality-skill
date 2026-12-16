import test from 'node:test';
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {mkdtempSync,readdirSync,readFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';

function fixture(t){
  const root=mkdtempSync(join(tmpdir(),'muse-recovery-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  function call(q,fail=false){
    const r=spawnSync(process.execPath,['scripts/muse.mjs'],{
      input:JSON.stringify({owner:'a',scope:'thread1',consent:true,...q}),
      encoding:'utf8',env:{...process.env,XDG_STATE_HOME:root}});
    if(fail){ assert.notEqual(r.status,0);return; }
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  }
  return {root,call};
}
const checkpoint={op:'checkpoint',persona:'Rei',growth:true,settings:{tone:'敬語',initiative:1,address:'ミオ'}};
test('会話履歴なしで設定と最新の成長を復元。要約を再学習せず、削除後の経験も戻さない',t=>{
  const {call,root}=fixture(t);
  call({...checkpoint,userText:'非保存の本文',token:'private-token',signal:{laugh:true}});
  const dir=join(root,'muse-personality-skill');
  assert.doesNotMatch(readFileSync(join(dir,readdirSync(dir)[0]),'utf8'),/非保存|private-token|laugh/);
  const use={useCheckpoint:true};
  call({...use,op:'customize',name:'ルナ',lock:['wit']});
  for(const id of ['x','y'])call({...use,op:'grow',id,signal:{success:'explore'}});
  call({...use,op:'grow',id:'z',signal:{stopJokes:true}});
  const resume={op:'resume',lang:'en'};
  const state=call(resume);
  assert.equal(state.persona,'Strategist');
  assert.deepEqual(state.settings,checkpoint.settings);
  assert.equal(state.growth.name,'ルナ');
  assert.deepEqual(state.growth.locks,['wit']);
  assert(state.boundaries.stopJokes);
  assert.deepEqual(call({...resume,id:'other',signal:{success:'steady'}}),state);
  const plan={...use,op:'plan',goal:'研修'};
  assert.equal(call(plan).axes[0],'発見');
  assert.equal(call(plan).suggest,false);
  assert.equal(call({...plan,initiative:5}).suggest,true);
  call({op:'feedback',topic:'研修',event:{priority:'快適さ'}});
  assert.equal(call({...resume,topic:'training'}).preference.priority,'comfort');
  const reset={op:'forgetGrowth',persona:'参謀'};
  const {token}=call(reset);
  call({...reset,token,action:'confirm'});
  assert.equal(call(plan).axes[0],'確実性');
  assert.equal(call(resume).growth.name,'');
  call({...checkpoint,growth:false});
  assert.equal(call(resume).growthEnabled,false);
  assert.equal(call(resume).growth,undefined);
});
test('保存同意と会話の分離、取消、更新時の古い確認の無効化',t=>{
  const {call,root}=fixture(t);
  for(const patch of [{consent:false},{scope:''},{preview:true},{settings:{token:'x'}}])call({...checkpoint,...patch},true);
  assert.deepEqual(readdirSync(root),[]);
  call(checkpoint);
  call({op:'resume',consent:false},true);
  for(const patch of [{owner:'b'},{scope:'thread2'}])assert.equal(call({op:'resume',...patch}).status,'missing');
  const reset={op:'forgetCheckpoint'};
  const pending=call(reset);
  assert.equal(pending.status,'needs_confirmation');
  assert.equal(call({...reset,action:'cancel'}).status,'cancelled');
  const {token}=call(reset);
  call({...checkpoint,persona:'職人'});
  assert.equal(call({...reset,action:'confirm',token}).status,'invalid');
  assert.equal(call({op:'resume'}).persona,'職人');
  assert.equal(call({...reset,action:'confirm',token:call(reset).token}).status,'deleted');
  assert.equal(call({op:'resume'}).status,'missing');
});

test('成長オフでも明示設定は有効。記録済みの成功例は使わず、今回の変更は一回限り',t=>{
  const {call}=fixture(t);
  call({...checkpoint,growth:false,settings:{initiative:1,curiosity:5,energy:1}});
  const plan={op:'plan',goal:'研修',useCheckpoint:true,topic:'研修'};
  let r=call(plan);
  assert.equal(r.suggest,false);
  assert(r.axes.includes('意外性'));
  assert.equal(call({...plan,initiative:5}).suggest,true);
  assert.equal(call(plan).suggest,false);
  const say={op:'respond',message:'集合は14時。',useCheckpoint:true};
  assert.equal(call(say).speech,say.message);
  assert.match(call({...say,energy:5}).speech,/よし/);
  assert.equal(call(say).speech,say.message);
  const feedback={op:'feedback',topic:'研修',event:{priority:'快適さ',helped:true,suggest:false,routine:'前回の工夫'}};
  call(feedback);call(feedback);
  r=call(plan);
  assert.equal(r.axes[0],'快適さ');
  assert.equal(r.reuse,undefined);
  assert.equal(r.habit,'指定あり');
  assert.equal(call({...plan,initiative:5}).suggest,false);
  assert.equal(call({...plan,growth:true}).reuse,'前回の工夫');
  assert.deepEqual(call({...plan,op:'resume'}).preference,{priority:'快適さ',suggest:false});
  assert.deepEqual(call({op:'show',topic:'研修',consent:false}),{});
  call({...say,initiative:6},true);
});

test('要約・引用・お試しから性格変更、学習、削除を行わない',t=>{
  const {call}=fixture(t);
  call(checkpoint);
  const initial=call({op:'resume'});
  const {token}=call({op:'forgetCheckpoint'});
  for(const key of ['summary','preview','quoted','thirdParty']){
    const context={[key]:true};
    call({...context,op:'respond',message:'確認',useCheckpoint:true,userText:'冗談はやめて',signal:{warm:true}});
    call({...context,...checkpoint,persona:'職人'},true);
    call({...context,op:'customize',useCheckpoint:true,lock:['all']},true);
    call({...context,op:'feedback',topic:'研修',event:{priority:'快適さ'}},true);
    call({...context,op:'forgetCheckpoint',action:'confirm',token},true);
    assert.deepEqual(call({op:'resume'}),initial);
  }
});

test('旧名を含むミックスを会話、選定、保存、復元で維持し、単独の記録から分ける',t=>{
  const {call}=fixture(t);
  const persona='聞き上手＋案内人ミックス';
  const config={persona,growth:true,settings:{energy:3,humor:2,initiative:3,curiosity:3,distance:3}};
  const context=call({op:'context',config,consent:false});
  assert.equal(context.persona,'聞き上手＋気配り上手');
  assert.equal(context.description,'話をじっくり聞いて、さりげなく気を配るタイプ');
  assert.equal(context.secondary.axis,'配慮');
  assert.equal(context.style,call({op:'context',persona:'聞き上手'}).style);
  const plan=call({op:'plan',session:context.session,goal:'家族旅行',consent:false});
  assert.deepEqual(plan.axes,['快適さ','配慮']);
  assert.equal(plan.session.persona,context.persona);
  const say=call({op:'respond',session:plan.session,message:'短くしたよ。',consent:false});
  assert.match(say.text,/短くしたよ/);
  call({op:'checkpoint',...config});
  call({op:'customize',useCheckpoint:true,name:'テスト',lock:['wit']});
  const restored=call({op:'resume',lang:'en'});
  assert.equal(restored.persona,'Listener + Guide');
  assert.equal(restored.growth.name,'テスト');
  assert.equal(call({op:'showGrowth',persona:restored.persona}).name,'テスト');
  assert.equal(call({op:'showGrowth',persona:'倾听者＋向导混合'}).name,'テスト');
  for(const other of ['聞き上手','案内人','案内人＋聞き上手'])
    assert.equal(call({op:'showGrowth',persona:other}).name,'');
  for(const other of ['聞き上手＋未知','聞き上手＋聞き上手','聞き上手＋職人＋参謀'])
    call({op:'context',persona:other},true);
});
