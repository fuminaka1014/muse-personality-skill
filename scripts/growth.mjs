import {stable,translatedIntro} from './language.mjs';
// Small, serializable relationship state. Raw messages never enter this object.
const paths = {
  explore: ['発見','寄り道好き','別の角度からも見てみよう。','もう一つ、意外な手があるかも。'],
  steady: ['確実性','裏取り上手','まず、確かなところから。','ひとつずつ確かめていこう。'],
  gentle: ['快適さ','ひと息上手','ひと息ついてからでいいよ。','無理のないところからいこう。'],
  simple: ['手軽さ','段取り上手','手数を減らしていこう。','まず、いちばん短い道から。']
};
const familiarLines = {
  聞き上手:['うん、聞いてるよ。','おかえり。ひと息つこうか。','いつもの席、空いてるよ。'],
  応援団長:['いいね、いこう！','よし、一緒にやろう！','今日もいいコンビでいこう！'],
  参謀:['順に見ていきましょう。','一緒に整理しましょう。','今日も二人で、要点からいきましょう。'],
  発明家:['じゃ、試してみよう。','さて、作戦会議だね。','相棒、今日の実験を始めようか。'],
  気配り上手:['ご一緒しましょう。','今日もご一緒できてうれしいです。','では、いつものようにご一緒に。'],
  探検家:['ねえ、聞いて。','一緒に見てみようよ。','今日も二人で、謎をひとつ解こう。'],
  職人:['よし。','一緒にやろう。','いつもの調子でいこう。'],
  語り部:['では、始めよう。','今日も同じ時間を少し。','二人の番組、今日も始めよう。']
};
const dimensions=['wit','initiative',...Object.keys(paths)];
const controls=[...dimensions,'warmth'];
const dayMs=86400000;
const milestones=[[7,2],[30,5],[90,9],[180,15]];
const styleDefaults={
  聞き上手:[-.35,-.35,'gentle'],応援団長:[.3,.45,'simple'],参謀:[-.35,.15,'steady'],
  発明家:[.45,.3,'explore'],気配り上手:[-.2,.1,'gentle'],探検家:[.15,.35,'explore'],
  職人:[-.4,-.25,'simple'],語り部:[.1,-.1,'gentle']
};

// Stable variation for one companion. No owner name is stored in this state.
function baseline(name,seed) {
  const [wit,initiative,favorite]=styleDefaults[name] ?? [0,0,null];
  let n=2166136261;
  for(const c of (name==='気配り上手'?'案内人':name)+'|'+seed) n=Math.imul(n^c.charCodeAt(0),16777619);
  return Object.fromEntries(dimensions.map(k=>{
    n=(Math.imul(n,1664525)+1013904223)>>>0;
    const center=k==='wit'?wit:k==='initiative'?initiative:k===favorite ? .52 : .23;
    return [k,center+(n/4294967296-.5)*.36];
  }));
}
export function newBond(name='',seed='') {
  const base=baseline(name,seed);
  return {version:2,nickname:"",style:name,base,target:{...base},locks:[],mood:null,
    firstDay:null,lastDay:null,activeDays:0,warmth:0,wit:base.wit,initiative:base.initiative,
    paths:Object.fromEntries(Object.keys(paths).map(k=>[k,base[k]])),
    muted:false,distant:false,recent:[],turns:0};
}
export function currentBond(value,name='',seed='') {
  if(value?.version===2 && value.style) {
    const clean=newBond(value.style);
    for(const key of Object.keys(clean)) if(Object.hasOwn(value,key)) clean[key]=value[key];
    clean.style=stable(clean.style);
    return clean;
  }
  const clean=newBond(name,seed);
  if(!value || value.version===2) return clean;
  // Older records had no reliable dates. Preserve learned values without inventing a history.
  for(const key of ['warmth','wit','initiative','paths','muted','distant','recent','turns'])
    if(Object.hasOwn(value,key)) clean[key]=value[key];
  for(const k of dimensions) clean.target[k]=clean.paths[k]??clean[k];
  return clean;
}
export function customize(bond,change) {
  const s=structuredClone(bond);
  const {lock=[],unlock=[],name}=change;
  for (const list of [lock,unlock]) {
    if(!Array.isArray(list)||list.some(k=>k!=='all'&&!controls.includes(k))) throw Error('Unknown growth control');
  }
  if (name!==undefined) {
    if(typeof name!=='string'||name.length>32||/[\r\n]/.test(name)) throw Error('Invalid display name');
    s.nickname=name.trim();
  }
  const keys=new Set(s.locks);
  for(const k of unlock.includes('all')?controls:unlock) keys.delete(k);
  for(const k of lock.includes('all')?controls:lock) keys.add(k);
  s.locks=[...keys];
  return s;
}

function adjust(s,k,direction) {
  if(s.locks.includes(k)) return;
  const axis=Object.hasOwn(paths,k);
  const portion=axis?s.paths:s;
  const positive=direction>0;
  const anchor=axis ? (positive?4.15:.05) : (positive?3.35:-3.35);
  const goal=anchor+.55*s.base[k];
  // Move the target with evidence, then close a fraction of the remaining gap.
  const old=s.target[k];
  const target=old+(goal-old)*.74;
  s.target[k]=target;
  portion[k]+=(target-portion[k])*(direction===-2 ? .65 : .39);
}
function moodAt(s,now) {
  return s.mood && now<s.mood.expires && s.turns<s.mood.until ? s.mood.kind : 'neutral';
}
const moodLines={
  celebrate:['やったね！頑張りが実ったね。','You did it! That work paid off.','成功了！努力有了回报。'],
  comfort:['そっか。今は無理しなくていいよ。','That sounds tough. Take your time.','辛苦了，先别勉强自己。'],
  focus:['要点からいこう。','Let’s keep this focused.','先说重点。']
};
export function growthView(bond,now=Date.now()) {
  const s=bond||newBond();
  const ranked=Object.keys(paths).sort((a,b)=>s.paths[b]-s.paths[a]);
  const best=ranked[0];
  const dominant=s.paths[best]>=1.95 && s.paths[best]>s.paths[ranked[1]] ? best : null;
  const days=s.lastDay===null?0:s.lastDay-s.firstDay;
  const level=s.distant?0:milestones.filter(([span,count])=>days>=span&&s.activeDays>=count).length;
  const stats={};
  for(const k of dimensions) {
    const percent=v=>Math.round((Object.hasOwn(paths,k)?v*20:50+v*12.5)*10)/10;
    stats[k]={initial:percent(s.base[k]),current:percent(s.paths[k]??s[k]),target:percent(s.target[k])};
  }
  return {level,closeness:['はじめまして','顔なじみ','気心が知れた仲','相棒','気の合う相棒'][level],
    days,activeDays:s.activeDays,mood:moodAt(s,now),stats,locks:[...s.locks],name:s.nickname||'',
    trait:dominant?paths[dominant][1]:'基本の性格',axis:dominant?paths[dominant][0]:null,
    wit:s.muted?1:Math.max(1,Math.min(5,2+Math.trunc(s.wit/1.55))),
    initiative:Math.max(1,Math.min(5,3+Math.trunc(s.initiative/1.5)))};
}

// Muse can classify a paraphrase via the small signal vocabulary. A direct
// correction takes precedence over inferred positive signals.
export function grow(profile, prior, turn, now=Date.now()) {
  const before = prior ?? newBond();
  if (turn.growth!==true || turn.preview || turn.summary || turn.quoted || turn.thirdParty || turn.serious || turn.only || turn.urgent) return before;
  if (!/^[a-zA-Z0-9_-]{1,64}$/.test(turn.id ?? '') || typeof turn.id!=='string') throw Error('固有のターンIDが必要です');
  if (before.recent.includes(turn.id)) return before;
  const s = structuredClone(currentBond(before,profile.name,turn.seed));
  const u = (turn.userText ?? '').trim();
  const signal = turn.signal ?? {};
  const allowed = ['mood','negative','warm','laugh','closer','distance','stopJokes','allowJokes','more','less','success'];
  if (Object.keys(signal).some(k=>!allowed.includes(k) || (!['success','mood'].includes(k) && typeof signal[k]!=='boolean'))) throw Error('未対応の反応です');
  if (!u && !Object.keys(signal).length) return before;
  const day=Math.floor(now/dayMs);
  const mood=signal.mood ?? (/落ち込|疲れた|しんどい|つらい|exhausted|feeling down|好累|难过/i.test(u)?'comfort':
    !signal.negative && !/不合格|未完成|落ちた/.test(u) && /合格した|受かった|完成した|\bi (?:passed|won)\b|我通过了|考上了/i.test(u)?'celebrate':
    /集中したい|集中モード|focus mode|专注模式/i.test(u)?'focus':null);
  if(mood!==null && mood!=='neutral' && !Object.hasOwn(moodLines,mood)) throw Error('Invalid mood');
  s.recent = [...s.recent,turn.id].slice(-32);
  s.turns++;
  if(mood==='neutral'||moodAt(s,now)==='neutral') s.mood=null;
  if(mood && mood!=='neutral') s.mood={kind:mood,expires:now+30*60000,until:s.turns+3};
  const distance = signal.distance || /馴れ馴れし|なれなれし|距離を置|距離が近|もっと丁寧|よそよそしくして/.test(u);
  const stop = signal.stopJokes || /冗談(?:は|を)?(?:なし|やめ|いらな|不要)|ふざけない|笑えない|面白くない/.test(u);
  const negative = signal.negative || distance || stop || /笑ってない|笑わなかった|ありがたくない|楽しくない|よくなかった|良くない|楽しくなかった|面白くなかった|助からな|良くなかった|うまくいかな|嬉しくな|嫌だった|やめて|笑えな|ないで|好きじゃない|いらない|つまらない/.test(u);
  if (distance) {s.distant=true;}
  else if (signal.closer || /もっと気軽に|もっと親しく|距離を縮め/.test(u)) s.distant=false;
  if (stop) {s.muted=true;}
  else if (signal.allowJokes || /冗談.*(?:再開|また言って|解禁)/.test(u)) s.muted=false;
  if (negative && !stop && !distance && /冗談|ジョーク|笑い|jokes?|humou?r|笑话|玩笑/i.test(u)) adjust(s,'wit',-1);
  const laugh = !negative && !s.muted && (signal.laugh || /笑った|おもしろい|面白い|ウケる|😂|🤣|(?:^|[^a-zA-Z0-9.])[wｗ]{2,}(?:$|[！!。\s])/.test(u));
  const less = signal.less || /提案.*(?:多すぎ|控えて|少なめ|いらない|しないで|不要)|聞くだけでいい/.test(u);
  if (less) adjust(s,'initiative',-2);
  else if (!negative && (signal.more || /提案.*(?:助かった|よかった|良かった)|もっと提案/.test(u))) adjust(s,'initiative',1);
  const success = !negative && (signal.success ||
    (/寄り道|発見|新しい視点|冒険/.test(u) && /よかった|良かった|楽しかった|成功/.test(u) ? 'explore' :
     /裏取り|確認|検証/.test(u) && /助かった|よかった|正解/.test(u) ? 'steady' :
     /休憩|ひと息|ゆっくり/.test(u) && /助かった|よかった|楽になった/.test(u) ? 'gentle' :
     /短く|省略|最短|手順を減ら/.test(u) && /助かった|よかった|正解/.test(u) ? 'simple' : null));
  if (success) {
    if (!Object.hasOwn(paths,success)) throw Error('不明な経験です');
    if (!s.locks.includes(success)) {
      adjust(s,success,1);
      const opposite={explore:'steady',steady:'explore'}[success];
      if(opposite) adjust(s,opposite,-1);
      // Independent traits may coexist. Only a recent shift in emphasis softens past habits.
      for(const k of Object.keys(paths)) if(k!==success && k!==opposite && !s.locks.includes(k)) {
        s.paths[k]+=(s.base[k]-s.paths[k])*.12;
        s.target[k]+=(s.base[k]-s.target[k])*.12;
      }
    }
  }
  if (!negative && !s.distant && (laugh || success || signal.warm || /助かった|ありがとう|うれしい|嬉しい|できたよ|気が合う/.test(u))) {
    if (!s.locks.includes('warmth') && (s.lastDay===null || day>s.lastDay)) {
      s.firstDay??=day;
      s.lastDay=day;
      s.activeDays++;
      s.warmth+=(12-s.warmth)/12;
    }
  }
  if (laugh && turn.humor!==1) adjust(s,'wit',1);
  return s;
}

export function adapt(profile, bond, task, now=Date.now()) {
  if (!bond || task.growth!==true || task.serious || task.urgent || task.only) return profile;
  const view=growthView(bond,now);
  const locked = bond.distant || task.distance===1 || task.formal;
  const level=locked ? 0 : Math.min(view.level, (task.distance ?? 5)-1);
  const signature = Object.values(paths).find(([axis])=>axis===view.axis);
  const greeting = locked ? '承知しました。' : level===4 ? 'いつもの呼吸でいこう。' : level>0 ? familiarLines[profile.name][level-1] : '';
  const flourish = signature && !locked && bond.turns%2===0 ? signature[2+(bond.turns%4===0?1:0)] : '';
  const humor=task.humor ?? view.wit;
  const playful = !locked && !task.tired && humor>=3 && !bond.muted &&
    bond.turns>0 && bond.turns%(humor===5?2:humor===4?3:4)===0 ? 'よし、作戦会議はおやつ持ち込み可で。' : '';
  const intro = playful || flourish || greeting;
  const feeling=moodLines[view.mood]?.[task.lang==='en'?1:task.lang==='zh'?2:0];
  return {...profile, keepDistance:locked, mood:view.mood, compactOpening:bond.base.initiative<(styleDefaults[profile.name]?.[1]??0), growthIntro:(!locked && feeling) || (task.lang && task.lang!=='ja' ? translatedIntro(profile,bond,task,view,{locked,playful,flourish,greeting,level}) : intro), growthLevel:level,
    growthAxis:view.axis,
    growthInitiative:task.initiative ?? (view.mood==='comfort'||view.mood==='focus'?1:view.initiative),
    growthHumor:bond.muted ? 1 : task.humor ?? view.wit,
    style:profile.style+' '+(locked?'丁寧に距離を保つ':view.closeness)+'。'+view.trait+'。'};
}
