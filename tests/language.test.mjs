import test from 'node:test';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {normalizeRequest,language} from '../scripts/language.mjs';

function call(input,dir){
  return JSON.parse(execFileSync(process.execPath,['scripts/muse.mjs'],{input:JSON.stringify(input),
    env:dir?{...process.env,XDG_STATE_HOME:dir}:process.env}));
}
test('言語の自動選択、明示指定、メニューと8人の声・励まし',()=>{
  assert.equal(language({userText:'太好笑了！'}),'zh');
  assert.equal(language({userText:'ありがとう'}),'ja');
  assert.equal(language({userText:'That was hilarious!'}),'en');
  assert.equal(language({userText:'こんにちは',lang:'zh-CN'}),'zh');
  for(const lang of ['en','zh']){
    const people=call({op:'profiles',lang});
    assert.equal(people.length,8);
    const first=call({op:'menu',lang}).text;
    assert.match(first,lang==='en'?/Take a quiz/:/测一测/);
    assert.doesNotMatch(first,/3\/5/);
    const menu=call({op:'menu',lang,detail:true}).text;
    assert.match(menu,lang==='en'?/10. Personality growth/:/10. 性格成长/);
    const message=lang==='en'?'Meet at 14:30 if it rains.':'下雨的话14:30集合。';
    const replies=people.map(p=>call({op:'respond',lang,persona:p.name,message}));
    for(const key of ['text','speech']){
      assert.equal(new Set(replies.map(r=>r[key])).size,8);
      assert(replies.every(r=>r[key].includes(message)));
    }
    assert(replies.every(r=>r.text!==r.speech));
    const support=people.map(p=>call({op:'respond',lang,persona:p.name,tired:true,message}).text);
    assert.equal(new Set(support).size,8);
    assert.doesNotMatch(support.join(''),/[ぁ-ヿ]/);
  }
});
test('冗談への反応と停止を言語間で共有',()=>{
  let session;
  const say=(id,persona,userText,message)=>{
    const res=call({op:'respond',growth:true,session,id,persona,userText,message});
    session=res.session;
    return res;
  };
  say('a','Kohaku','That was hilarious!','Ready?');
  assert.equal(say('b','琥珀','太好笑了！','好的。').growth.wit,3);
  assert.equal(say('c','コハク','ありがとう','始めよう。').growth.level,0);
  assert.equal(say('d','琥珀','别开玩笑','好的。').growth.wit,1);
  assert.equal(say('e','Kohaku','That was hilarious!','OK.').growth.wit,1);
  for(const userText of ['That was not funny','不好笑','I did not enjoy the detour','不喜欢探索']){
    assert.equal(normalizeRequest({userText}).signal.negative,true);
  }
});
test('英中日で保存された経験・好みを共有し、利用者と分野を分離',t=>{
  const dir=mkdtempSync(join(tmpdir(),'muse-language-'));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const run=q=>call({growth:true,owner:'person',consent:true,...q},dir);
  run({op:'grow',persona:'Rei',userText:'I loved the detour',id:'1'});
  run({op:'grow',persona:'玲',userText:'我喜欢探索',id:'2'});
  assert.equal(run({op:'showGrowth',persona:'レイ'}).trait,'寄り道好き');
  assert.equal(run({op:'plan',persona:'Rei',goal:'Choose training'}).axes[0],'discovery');
  run({op:'feedback',topic:'training',event:{priority:'comfort',suggest:false}});
  const q={op:'plan',persona:'玲',lang:'zh',topic:'培训',goal:'选择课程'};
  assert.equal(run(q).axes[0],'舒适度');
  assert.equal(run({...q,topic:'旅行'}).axes[0],'探索');
  assert.equal(run({...q,owner:'another'}).axes[0],'可靠性');
  assert.equal(run({...q,lang:'ja',topic:'研修'}).suggest,false);
});
test('多言語の資料を原文で検索し、比較、提案、作業を返答言語で生成',()=>{
  const docs=[{source:'memo',text:'Official guide\n官方已确认\n公式の資料'}];
  const c=call({op:'collect',lang:'en',persona:'Rei',goal:'Research',documents:docs});
  assert.equal(c.passages.length,3);
  assert.equal(c.passages[1].quote,'官方已确认');
  assert.match(c.policy.queries[0],/official/);
  for(const lang of ['en','zh']){
    const en=lang==='en';
    const checks={limit:true};
    const options=['A','B'].map((name,i)=>({name,checks,steps:[en?'Check seats':'核对座位'],
      facts:{[en?'reliability':'可靠性']:{source:'guide',value:i,quote:en?'Official record':'官方记录'}}}));
    const result=call({op:'decide',lang,persona:'Rei',goal:en?'Choose':'选择',options,required:['limit']});
    assert.equal(result.selected,'B');
    assert.equal(result.work[0].body[0][1],en?'reliability':'可靠性');
    assert.match(result.speech,en?/My pick is B/:/我推荐B/);
    assert.doesNotMatch(result.text+result.speech+result.suggestion,/[ぁ-ヿ]/);
  }
});

test('古い会話を引き継いでも廃止した項目は出力しない',()=>{
  const q={op:'respond',persona:'Sora',growth:true,message:'Hello'};
  const {session}=call({...q,id:'a',userText:'Thank you'});
  session.bond.phrase={words:'legacy-secret',accepted:true};
  session.bond.retired=['old-topic'];
  const result=call({...q,session});
  assert.equal(result.session.bond.warmth,1);
  assert.doesNotMatch(JSON.stringify(result),/legacy-secret|old-topic|phrase|retired/);
});

test('日英中で原稿をそのまま維持し、提案・距離・調査の指定を成長と独立に適用',()=>{
  for(const lang of ['ja','en','zh']){
    const q={op:'respond',lang,persona:'参謀',message:'  14:00\nABC-01  ',energy:5};
    for(const flag of ['only','urgent','serious']){
      assert.deepEqual(call({...q,[flag]:true}),{text:q.message,speech:q.message});
      assert.equal(call({...q,[flag]:true,goal:'研修',op:'plan',suggest:true}).suggest,false);
    }
    assert(call({...q,distance:1}).text.startsWith({ja:'承知しました。',en:'Understood.',zh:'好的，明白了。'}[lang]));
    const p={op:'plan',lang,persona:'発明家',goal:'研修',curiosity:1,initiative:1};
    const plan=call(p);
    assert.equal(plan.axes[0],{ja:'確実性',en:'reliability',zh:'可靠性'}[lang]);
    assert.equal(plan.suggest,false);
    assert.notDeepEqual(plan.queries,call({...p,curiosity:3}).queries);
  }
});
