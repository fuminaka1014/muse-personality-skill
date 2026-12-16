import {characterDescription,setupStep,storageKey,stable,normalizeRequest,translatedView,translatedPlan,localizedDecision,menu,label,lines} from './language.mjs';
import {readFile, mkdir, writeFile, rename, unlink, chmod} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {createHash, randomUUID} from 'node:crypto';
import {readProfiles, learn, plan, collect, decide, respond} from './personality.mjs';

import {grow,adapt,customize,currentBond,growthView} from './growth.mjs';

const stateDir = join(process.env.XDG_STATE_HOME || join(homedir(),'.local','state'),'muse-personality-skill');
const hash = value => createHash('sha256').update(JSON.stringify(value)).digest('hex');
async function load(file, fallback) {
  try { return JSON.parse(await readFile(file,'utf8')); }
  catch(e) { if (e.code !== 'ENOENT') throw e; return fallback; }
}
async function save(file, value) {
  await mkdir(stateDir,{recursive:true,mode:0o700});
  await chmod(stateDir,0o700);
  const temp = file+'.'+randomUUID();
  await writeFile(temp,JSON.stringify(value),{mode:0o600,flag:'wx'});
  if (!file.endsWith(".reset")) await remove(file+".reset");
  await rename(temp,file);
}
async function remove(file) {
  try { await unlink(file); } catch(e) { if (e.code !== 'ENOENT') throw e; }
}

// A confirmation is scoped to one record and its current revision.
async function requestReset(q,file,target) {
  const pending=file+'.reset';
  const tr=(ja,en,zh)=>({ja,en,zh})[q.lang];
  const record=await load(file,null);
  if (!record) {
    await remove(pending);
    return {status:'empty',text:tr('消す記録はありません。','Nothing to reset.','没有可清除的记录。')};
  }
  const revision=hash(record);
  if (q.action==='cancel') {
    await remove(pending);
    return {status:'cancelled',text:tr('変更せずに戻りました。','Nothing changed.','已取消，记录不变。')};
  }
  if (q.action==='confirm') {
    const ticket=await load(pending,null);
    if (!ticket || ticket.token!==q.token || ticket.expires<=Date.now() || ticket.revision!==revision) {
      return {status:'invalid',text:tr('確認が無効です。削除せずに止めました。','Confirmation expired or changed. Nothing was deleted.','确认已失效，未删除记录。')};
    }
    await unlink(pending);
    await unlink(file);
    return {status:'deleted',text:tr(target+'の記録をリセットしました。','Reset complete for '+target+'.','已重置'+target+'的记录。')};
  }
  const token=randomUUID();
  await save(pending,{token,revision,expires:Date.now()+300000});
  const growth=q.op==='forgetGrowth';
  const text=q.op==='forgetCheckpoint' ? tr(
    'この会話の復元用設定を本当に消しますか？ 成長記録と分野別の好みは残ります。',
    'Delete the saved settings for this chat? Growth and topic preferences will stay.',
    '确定要删除此对话的恢复设置吗？成长记录和分类偏好会保留。')
    : growth ? tr(
    target+'との親しさ、育った性格、相棒の表示名と固定設定を本当に消しますか？ 基本性格、分野別の好み、会話履歴は残ります。',
    'Reset your relationship, nickname, locks and learned traits with '+target+'? Base personality, topic preferences and chat history will stay.',
    '确定要清除与'+target+'的亲密度、昵称、锁定设置和成长记录吗？保留基本性格、分类偏好和聊天记录。')
    : tr('「'+target+'」の優先条件、提案の好み、成功した工夫を本当に消しますか？ 相棒の成長と他の分野は残ります。',
    'Delete priorities, suggestion preferences and routines for '+target+'? Growth and other topics will stay.',
    '确定要清除“'+target+'”的优先条件、建议偏好和成功经验吗？保留性格成长和其他分类。');
  return {status:'needs_confirmation',token,text:text+tr(
    ' 元には戻せません。「消す」か「キャンセル」で答えてください。',
    ' This cannot be undone. Reply “Delete” or “Cancel”.',
    ' 无法撤销。请回复“删除”或“取消”。')};
}

// Save only confirmed settings. Growth and topic preferences have their own
// lifetimes, so recovery always reads the live records, never copies them.
function settingsOnly(settings={}) {
  const result={};
  for(const [key,value] of Object.entries(settings)){
    const numeric=['energy','humor','initiative','curiosity','distance'].includes(key);
    const text=['tone','firstPerson','address'].includes(key);
    if(numeric ? !Number.isInteger(value)||value<1||value>5 :
      !text||typeof value!=='string'||value.length>64||/[\x00-\x1f]/.test(value))
      throw Error('Invalid setting: '+key);
    result[key]=value;
  }
  return result;
}

// Keep ordered pairs distinct. Each side accepts the same aliases as a solo style.
function personaKey(name){
  if(typeof name!=='string') return name;
  const parts=name.trim().split(/[+＋]/);
  if(parts.length!==2) return stable(name);
  parts[1]=parts[1].replace(/(?:ミックス|\s+mix|混合)$/i,'');
  return parts.map(stable).join('＋');
}
function resolveStyle(profiles,name){
  if(typeof name!=='string') return null;
  const keys=name.split('＋');
  const primary=profiles.find(p=>p.name===keys[0]);
  if(keys.length===1) return primary;
  const secondary=profiles.find(p=>p.name===keys[1]);
  if(keys.length!==2 || !primary || !secondary || primary===secondary) return null;
  return {...primary,second:secondary.first,secondary};
}

// Accept setup.config, its spread form, or just the previous session. Never
// let configuration data supply an operation, a storage identity or consent.
const conversationOps=['context','respond','grow','plan','collect','decide','customize'];
function confirmedConfig(value){
  if(!value || typeof value.persona!=='string' || typeof value.growth!=='boolean')
    throw Error('確定した設定が必要です');
  return {persona:personaKey(value.persona),growth:value.growth,settings:settingsOnly(value.settings)};
}
async function main(q) {
  let config;
  if(conversationOps.includes(q.op) && !q.useCheckpoint){
    const supplied=q.config ?? (q.settings && q.persona ? q : null);
    const carried=q.session?.config;
    if(supplied) config=confirmedConfig(supplied);
    else if(carried && (!q.persona || personaKey(q.persona)===personaKey(carried.persona)))
      config=confirmedConfig(carried);
    if(config){
      if(q.persona && personaKey(q.persona)!==config.persona) throw Error('設定と相棒が一致しません');
      q={...config.settings,growth:config.growth,persona:config.persona,...q};
    }else if(!q.persona && q.session?.persona) q.persona=q.session.persona;
  }
  q=normalizeRequest(q);
  q.persona=personaKey(q.persona);
  // Context supplied by a host may be useful for answering, never for learning
  // or approving a change. A preview must not even create a reset ticket.
  if(q.preview || q.summary || q.quoted || q.thirdParty) {
    if(['feedback','customize','checkpoint','forget','forgetGrowth','forgetCheckpoint'].includes(q.op))
      throw Error('本人の確定した操作が必要です');
    q.preview=true;
  }
  for(const key of ['energy','humor','initiative','curiosity','distance']){
    if(q[key]!==undefined) settingsOnly({[key]:q[key]});
  }
  const source=await readFile(new URL('../SKILL.md',import.meta.url),'utf8');
  const profiles = readProfiles(source);
  const lang=q.lang;
  const local=lang!=='ja';
  if(q.op==='setup'){
    const step=setupStep(lang,source,q.answers);
    if(step.key==='done') step.session={persona:personaKey(step.config.persona),config:step.config,lang};
    return step;
  }
  if (q.op==='menu') return {text:menu(lang,source,q.detail===true)};
  if (q.op==='profiles' && local) return profiles.map(p=>{
    const [style,rhythm,,research,work,extra]=lines(p,lang);
    return {name:label(p.name,lang),first:label(p.first,lang),second:label(p.second,lang),style,rhythm,research,work,extra};
  });
  if (q.op === 'profiles') return profiles;
  const saved = q.owner !== undefined;
  if (saved && (typeof q.owner!=='string' || !q.owner.trim())) throw Error('owner が必要です');
  const recovery=['checkpoint','resume','forgetCheckpoint'].includes(q.op);
  const useSaved=q.useCheckpoint===true;
  if(recovery || useSaved){
    if(!saved || q.consent!==true || typeof q.scope!=='string' || !q.scope.trim())
      throw Error('復元には本人の保存同意、owner、scope が必要です');
    const path=join(stateDir,'settings-'+hash([q.owner,q.scope])+'.json');
    if(q.op==='forgetCheckpoint') return requestReset(q,path,'settings');
    if(q.op==='checkpoint'){
      if(q.preview || !resolveStyle(profiles,q.persona) || typeof q.growth!=='boolean')
        throw Error('確定した性格と成長のオン・オフが必要です');
      const record={version:1,persona:q.persona,growth:q.growth,settings:settingsOnly(q.settings)};
      await save(path,record);
      return {status:'saved'};
    }
    if(q.op!=='resume' && !conversationOps.includes(q.op))
      throw Error('復元対象外の操作です');
    const record=await load(path,null);
    if(record) record.persona=personaKey(record.persona);
    if(!record) return {status:'missing'};
    if(record.version!==1 || typeof record.growth!=='boolean' || !resolveStyle(profiles,record.persona))
      throw Error('Invalid checkpoint');
    const settings=settingsOnly(record.settings);
    if(q.op==='resume'){
      q={op:'resume',owner:q.owner,topic:q.topic,lang,consent:true,persona:record.persona,growth:record.growth,settings};
    } else {
      if(q.persona && q.persona!==record.persona) throw Error('保存された相棒と一致しません');
      q={...settings,growth:record.growth,...q,persona:record.persona};
    }
  }
  const hasTopic = typeof q.topic==='string' && !!q.topic.trim();
  const file = saved && hasTopic ? join(stateDir,hash([q.owner,q.topic])+'.json') : null;
  if (['show','feedback','forget'].includes(q.op) && !file) throw Error('owner と topic が必要です');
  const pref = file && q.consent!==false ? await load(file,{}) : {};
  const visiblePref=p=>local && p.priority ? {...p,priority:label(p.priority,lang)} : p;
  if (q.op === 'show') return visiblePref(pref);
  if (q.op === 'forget' || q.op === 'feedback') {
    if (!saved || q.consent !== true) throw Error('本人の保存・削除の指定と owner、topic が必要です');
    if (q.op === 'forget') {
      return requestReset(q,file,label(q.topic,lang));
    }
    if (!q.event || !Object.keys(q.event).length || Object.keys(q.event).some(k=>!['priority','suggest','helped','routine'].includes(k))) throw Error('不明なフィードバックです');
    const next = learn(pref,q.event);
    await save(file,next);
    return visiblePref(next);
  }
  const base = resolveStyle(profiles,q.persona);
  if (!base) throw Error('persona に登録済みの相棒を指定してください');
  const pair=q.persona.split('＋');
  const display=pair.map(k=>label(k,lang)).join(lang==='en'?' + ':'＋');
  const description=local?display:characterDescription(...pair);
  const identity=pair.map(storageKey).join('＋');
  const bondFile = saved ? join(stateDir,'bond-'+hash([q.owner,identity])+'.json') : null;
  if (q.op==='forgetGrowth') {
    if (!bondFile || q.consent!==true) throw Error('削除対象と本人の指定が必要です');
    return requestReset(q,bondFile,display);
  }
  const persistent = bondFile && q.consent===true;
  const enabled = q.growth===true;
  const seed=persistent ? hash([q.owner,identity]) : randomUUID();
  if (q.op==='showGrowth') {
    if (!persistent) throw Error('本人の指定が必要です');
    const savedBond=currentBond(await load(bondFile,null),base.name,seed);
    return local ? translatedView(growthView(savedBond),base,savedBond,lang) : growthView(savedBond);
  }
  if(q.op==='customize' && (!enabled || q.preview)) throw Error('成長オンで設定してください');
  const stored = !enabled ? null : persistent ? await load(bondFile,null) :
    personaKey(q.session?.persona)===q.persona ? q.session.bond : null;
  const prior = enabled ? currentBond(stored,base.name,seed) : null;
  const next = q.op==='context' ? prior : q.op==='customize' ? customize(prior,q) :
    enabled && (q.userText || q.signal) ? grow(base,prior,q) : prior;
  const profile = adapt(base,next,q);
  // Keep the user's explicit priorities and opt-outs when learning is paused.
  const effective = q.growth===false ? Object.fromEntries(
    Object.entries(pref).filter(([key])=>['priority','suggest'].includes(key))) : pref;
  let result;
  switch(q.op) {
    case 'context': {
      const [style,rhythm]=local?lines(base,lang):[base.style,base.rhythm];
      const settings={};
      for(const key of ['energy','humor','initiative','curiosity','distance','tone','firstPerson','address'])
        if(q[key]!==undefined) settings[key]=q[key];
      result={persona:display,description,style,rhythm,
        ...(base.secondary?{secondary:{name:label(base.secondary.name,lang),
          cue:local?lines(base.secondary,lang)[3]:base.secondary.style,
          axis:label(base.secondary.first,lang)}}:{}),
        settings:settingsOnly(settings),growthEnabled:enabled,
        ...(enabled?{boundaries:{stopJokes:prior.muted,distance:prior.distant}}:{})};
      break;
    }
    case 'resume':
      result={status:'restored',persona:display,description,settings:q.settings,growthEnabled:enabled,
        ...(file ? {preference:visiblePref(effective)} : {}),
        ...(enabled ? {boundaries:{stopJokes:prior.muted,distance:prior.distant}} : {})};
      break;
    case 'customize': case 'grow': result={}; break;
    case 'respond': result=respond(profile,q); break;
    case 'decide': result=decide(profile,q,effective); break;
    case 'plan': result=plan(profile,q,effective); break;
    case 'collect': {
      const policy=plan(profile,q,effective);
      const passages=collect(policy,q.documents);
      result={policy,passages:local ? passages.map(h=>({...h,axis:label(h.axis,lang)})) : passages};
      break;
    }
    default: throw Error('不明な操作です');
  }
  if (local && q.op==='plan') result=translatedPlan(result,profile,q.goal,lang);
  if (local && q.op==='collect') result.policy=translatedPlan(result.policy,profile,q.goal,lang);
  if (local && q.op==='decide') result=localizedDecision(result,profile,q);
  if (enabled) {
    if (persistent && next!==prior) await save(bondFile,next);
    result.growth=local ? translatedView(growthView(next),base,next,lang) : growthView(next);
    if (!persistent) result.session={persona:q.persona,bond:next,lang};
  }
  if(config && !persistent){
    result.session={...result.session,persona:q.persona,lang,config};
    if(!enabled && q.session?.bond && personaKey(q.session.persona)===q.persona)
      result.session.bond=currentBond(q.session.bond,base.name,seed);
  }
  return result;
}

try {
  let input = '';
  process.stdin.setEncoding('utf8');
  for await (const part of process.stdin) input += part;
  console.log(JSON.stringify(await main(JSON.parse(input)),null,2));
} catch(e) {
  console.error(e.message);
  process.exitCode = 1;
}
