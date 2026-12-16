import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync, mkdtempSync, rmSync, readdirSync, statSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {spawnSync} from 'node:child_process';
import {readProfiles,decide,respond} from '../scripts/personality.mjs';
import {customize,currentBond,newBond,grow,growthView,adapt} from '../scripts/growth.mjs';

const profiles=readProfiles(readFileSync('SKILL.md','utf8'));
const workshop=JSON.parse(readFileSync('examples/workshop.json','utf8'));
const [nagi,,rei,kohaku]=profiles;
const turn=(id,userText,extra={})=>({growth:true,id:String(id),userText,...extra});
const say=(person,s,t)=>respond(adapt(person,s,t),{...t,message:'明日14時、雨なら東口。'});
function follow(person,texts,days) {
  let state=newBond();
  return texts.map((text,i)=>{
    const t=turn(i,text);
    state=grow(person,state,t,days && days[i]*86400000);
    return {state,...say(person,state,t)};
  });
}

test('全員で5段階の距離感。会話量だけでは進まず、距離の希望を即時反映',()=>{
  for(const p of profiles){
    const history=follow(p,Array(15).fill('ありがとう'),[0,7,10,20,30,40,50,60,90,100,110,120,130,150,180]);
    const times=[0,1,4,8,14].map(i=>history[i]);
    assert.deepEqual(times.map(x=>growthView(x.state).level),[0,1,2,3,4]);
    for(const key of ['text','speech']){
      assert.equal(new Set(times.map(x=>x[key])).size,5);
      assert(times.every(x=>x[key].includes('明日14時、雨なら東口。')));
    }
    const back=turn(16,'距離が近すぎる');
    const state=grow(p,history.at(-1).state,back);
    assert.equal(growthView(state).level,0);
    assert.match(say(p,state,back).speech,/承知しました/);
    assert.equal(growthView(follow(p,Array(15).fill('次の質問'))[14].state).level,0);
  }
});
test('同じレイから別々の個性が育ち、調査順・成果物・選択も変化。経験の偏りは修正可能',()=>{
  const explore=follow(rei,['寄り道が楽しかった','新しい視点がよかった']);
  const steady=follow(rei,['裏取りが助かった','確認して正解']);
  const evaluate=s=>decide(adapt(rei,s,{growth:true}),workshop);
  const a=evaluate(explore[1].state),b=evaluate(steady[1].state);
  assert.equal(evaluate(explore[0].state).selected,b.selected);
  assert.equal(a.selected,'現場見学');
  assert.equal(b.selected,'録画と確認問題');
  assert.notEqual(a.policy.queries[0],b.policy.queries[0]);
  assert.notDeepEqual(a.work,b.work);
  assert.notEqual(a.speech,b.speech);
  assert.equal(decide(adapt(rei,explore[1].state,{growth:true}),{...workshop,priority:'快適さ'}).selected,'ペアで練習');
  let state=explore[1].state;
  for(const i of [3,4,5]) state=grow(rei,state,turn(i,'確認して正解'));
  assert.equal(evaluate(state).selected,b.selected);
  assert.equal(growthView(state).trait,'裏取り上手');
});
test('笑いの反応でユーモアだけを調整し、話題は記録しない',()=>{
  const {state,text}=follow(kohaku,['猫で笑った','白紙の話で笑った'])[1];
  assert.equal(growthView(state).wit,3);
  assert.doesNotMatch(JSON.stringify({state,text}),/白紙|猫|phrase|retired/);
});
test('冗談停止、提案の増減、明示設定の優先',()=>{
  const muted=follow(nagi,['猫で笑った','冗談はやめて','猫で笑った'])[2];
  assert.equal(growthView(muted.state).wit,1);
  const less=follow(rei,['提案は控えて'])[0].state;
  assert.equal(decide(adapt(rei,less,{growth:true}),workshop).suggestion,null);
  const more=follow(rei,['もっと提案して','提案が助かった'])[1].state;
  assert.match(decide(adapt(rei,more,{growth:true}),workshop).suggestion,/最初の一歩/);
  assert.equal(decide(adapt(rei,more,{growth:true}),{...workshop,suggest:false}).suggestion,null);
});
test('停止・お試し・深刻な相談・原稿指定・再送では学習しない',()=>{
  const original=grow(rei,newBond(),turn(1,'ありがとう'));
  assert.equal(grow(rei,original,turn(1,'ありがとう')),original);
  for(const flag of [{growth:false},{preview:true},{serious:true},{only:true},{urgent:true}]){
    assert.equal(grow(rei,original,turn(2,'ありがとう',flag)),original);
  }
  const learned=follow(rei,['発見がよかった','寄り道が楽しかった'])[1].state;
  assert.equal(adapt(rei,learned,{growth:false}),rei);
  assert.equal(adapt(rei,learned,{growth:true,serious:true}),rei);
});
test('実行プロセスをまたいだ保存、本人と相棒の分離、削除、同意なしの会話内引き継ぎ',t=>{
  const root=mkdtempSync(join(tmpdir(),'muse-bond-'));
  t.after(()=>rmSync(root,{recursive:true,force:true}));
  const call=q=>{
    const r=spawnSync(process.execPath,['scripts/muse.mjs'],{input:JSON.stringify({op:'grow',persona:'レイ',owner:'one',growth:true,...q}),encoding:'utf8',env:{...process.env,XDG_STATE_HOME:root}});
    assert.equal(r.status,0,r.stderr);
    return JSON.parse(r.stdout);
  };
  const one=call(turn(1,'ありがとう'));
  assert.equal(call({...turn(2,'ありがとう'),session:one.session}).growth.activeDays,1);
  assert.deepEqual(readdirSync(root),[]);
  const persist=q=>call({consent:true,...q});
  persist(turn(1,'秘密の会話。寄り道が楽しかった'));
  persist(turn(2,'新しい視点がよかった'));
  assert.equal(persist(workshop).selected,'現場見学');
  assert.equal(persist({...workshop,growth:false}).selected,'録画と確認問題');
  assert.equal(persist({...workshop,owner:'two'}).selected,'録画と確認問題');
  assert.equal(persist({op:'showGrowth',persona:'ナギ'}).level,0);
  assert.equal(persist({op:'showGrowth'}).trait,'寄り道好き');
  const dir=join(root,'muse-personality-skill');
  const file=join(dir,readdirSync(dir)[0]);
  assert.equal(statSync(file).mode & 0o777,0o600);
  assert.doesNotMatch(readFileSync(file,'utf8'),/秘密の会話|寄り道が楽しかった/);
  persist({op:'customize',persona:'Strategist',name:'ルナ',lock:['initiative']});
  const again=persist({op:'showGrowth',persona:'军师'});
  assert.equal(again.name,'ルナ');
  assert.deepEqual(again.locks,['initiative']);
  assert.equal(again.trait,'寄り道好き');
  const reset={op:'forgetGrowth'};
  const request=persist(reset);
  assert.equal(request.status,'needs_confirmation');
  assert.match(request.text,/参謀.*本当に消しますか/);
  const confirm={...reset,action:'confirm',token:request.token};
  assert.equal(persist({...confirm,token:'wrong'}).status,'invalid');
  assert.equal(persist({...confirm,persona:'ナギ'}).status,'empty');
  assert.equal(persist({op:'showGrowth'}).trait,'寄り道好き');
  persist(turn(9,'助かった'));
  assert.equal(persist(confirm).status,'invalid');
  const renewed=persist({...reset,lang:'en'});
  assert.match(renewed.text,/Strategist/);
  assert.equal(persist({...confirm,token:renewed.token}).status,'deleted');
  assert.equal(persist({...confirm,token:renewed.token}).status,'empty');
  assert.deepEqual(readdirSync(dir),[]);
  assert.equal(persist(workshop).selected,'録画と確認問題');
});

test('同日の連投と待機だけでは親しさは進まず、長期の反応は上限手前で収束し、逆方向にも動く',()=>{
  let s=newBond(rei.name,'long');
  const gains=[];
  for(let i=0;i<10000;i++){
    const prev=s;
    s=grow(rei,s,turn(i,'',{signal:{success:'explore',more:true,laugh:true}}),0);
    if(i<8) gains.push(s.paths.explore-prev.paths.explore);
  }
  assert(gains.every((v,i)=>v>0&&(!i||v<gains[i-1])));
  const view=growthView(s,365*86400000);
  assert.equal(view.activeDays,1);
  assert.equal(view.level,0);
  for(const k of ['wit','initiative','explore']){
    assert.equal(view.stats[k].current,view.stats[k].target);
    assert(view.stats[k].current<100);
  }
  for(let i=0;i<5;i++) s=grow(rei,s,turn('r'+i,'',{signal:{success:'steady',less:true}}),86400000);
  assert.equal(growthView(s).axis,'確実性');
  assert(s.initiative<0);
  assert.equal(growthView(s).level,0);
});
test('短期の気分は長期値に影響せず、30分または3ターンで終了',()=>{
  const start=newBond(rei.name,'m');
  let s=grow(rei,start,turn(1,'疲れた'),0);
  assert.deepEqual(growthView(s).stats,growthView(start).stats);
  assert.equal(growthView(s,1799999).mood,'comfort');
  assert.equal(growthView(s,1800000).mood,'neutral');
  assert.equal(adapt(rei,s,{growth:true},0).growthInitiative,1);
  for(let i=2;i<=4;i++){
    s=grow(rei,s,turn(i,'次へ'),i);
    assert.equal(growthView(s,i).mood,i<4?'comfort':'neutral');
  }
});
test('固定した軸は目標値も維持。全固定中も明示的な停止や解除は有効',()=>{
  const s=customize(newBond(rei.name,'a'),{lock:['wit']});
  const t=grow(rei,s,turn(1,'笑った、もっと提案して'));
  assert.equal(s.wit,t.wit);
  assert.equal(s.target.wit,t.target.wit);
  assert(t.initiative>s.initiative);
  const frozen=customize(t,{lock:['all']});
  const next=grow(rei,frozen,turn(2,'寄り道が楽しかった、もっと提案して'),Date.now()+86400000);
  assert.deepEqual(growthView(frozen).stats,growthView(next).stats);
  assert.equal(frozen.activeDays,next.activeDays);
  assert(grow(rei,next,turn(3,'冗談はやめて')).muted);
  const free=customize(next,{unlock:['all']});
  assert(grow(rei,free,turn(4,'笑った')).wit>free.wit);
});
test('同じスタイルにも安定した個体差があり、旧形式の履歴に日付を補わない',()=>{
  const replies=new Set();
  for(let i=0;i<30;i++){
    const s=newBond(rei.name,String(i));
    assert.deepEqual(s,newBond(rei.name,String(i)));
    replies.add(say(rei,s,{growth:true}).text);
  }
  assert(replies.size>1);
  const old=currentBond({wit:2,warmth:9,muted:true},rei.name,'a');
  assert.equal(old.wit,2);
  assert(old.muted);
  assert.equal(growthView(old).level,0);
});

test('一般的な否定やURLを笑いと誤認せず、提案を断られたら積極性だけを下げる',async()=>{
  const {normalizeRequest}=await import('../scripts/language.mjs');
  const s=newBond(rei.name,'audit');
  for(const u of ['www.example.com','明日は行かないで','I do not have a ticket','不喜欢探索','不合格した','I wonder why']){
    const v=growthView(grow(rei,s,normalizeRequest(turn(1,u))));
    assert.deepEqual(v.stats,growthView(s).stats,u);
    assert.equal(v.activeDays,0,u);
    assert.equal(v.mood,'neutral',u);
  }
  for(const u of ['提案はいらない','No more suggestions','不要建议']){
    const next=grow(rei,s,normalizeRequest(turn(1,u)));
    assert.equal(next.wit,s.wit);
    assert(next.initiative<s.initiative);
  }
});
