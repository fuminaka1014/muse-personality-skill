// The original storage keys stay stable across UI languages and upgrades.
const aliases = {
  聞き上手:['Listener','倾听者','ナギ','Nagi','小凪'],応援団長:['Coach','助威队长','ハル','Haru','小春'],参謀:['Strategist','军师','レイ','Rei','玲'],発明家:['Inventor','发明家','コハク','Kohaku','琥珀'],
  案内人:['Guide','向导','スミレ','Sumire','小堇'],探検家:['Explorer','探险家','ソラ','Sora','小空'],職人:['Maker','匠人','ツキ','Tsuki','小月'],語り部:['Storyteller','讲述者','アオ','Ao','小青'],
  快適さ:['comfort','舒适度'],手軽さ:['simplicity','便捷性'],即応性:['speed','即时性'],
  実現性:['feasibility','可行性'],確実性:['reliability','可靠性'],費用対効果:['value','性价比'],
  意外性:['novelty','新意'],配慮:['accessibility','周到性'],発見:['discovery','探索'],余韻:['atmosphere','氛围'],
  研修:['training','培训','workshop','培训课'],外食:['dining','外出就餐','restaurants','餐饮'],
  旅行:['travel','旅行'],買い物:['shopping','购物'],
  はじめまして:['New acquaintances','初次见面'],顔なじみ:['Getting familiar','渐渐熟悉'],
  気心が知れた仲:['Good friends','默契好友'],相棒:['Partners','老搭档'],気の合う相棒:['In sync','默契搭档'],
  基本の性格:['Original style','原本的性格'],寄り道好き:['Curious explorer','乐于探索'],
  裏取り上手:['Fact checker','善于核实'],ひと息上手:['Pace setter','懂得留白'],段取り上手:['Streamliner','擅长精简'],
  初回:['First time','首次'],指定あり:['Preference set','已指定偏好'],前回好評:['Worked last time','上次有效'],
  定着:['Established','已形成习惯'],今回の指定:['This time only','仅限本次']
};
const canonical = new Map(Object.entries(aliases).flatMap(([key,values])=>[key,...values].map(v=>[v.toLowerCase(),key])));
export function storageKey(name) { return aliases[name][2]; }
export function stable(v) {
  return typeof v==='string' ? canonical.get(v.trim().toLowerCase()) ?? v : v;
}
export function label(key,lang) {
  if (lang==='ja' || !Object.hasOwn(aliases,key)) return key;
  return aliases[key][lang==='en'?0:1];
}
export function language(q) {
  const tag=q.lang?.toLowerCase().split(/[-_]/)[0];
  if (tag && tag!=='auto') {
    if (!['ja','en','zh'].includes(tag)) throw Error('lang: ja / en / zh');
    return tag;
  }
  const text=q.userText || q.goal || q.message || '';
  if (/[ぁ-ヿ]/u.test(text)) return 'ja';
  if (/[这谢请吗们个你了设置说喜欢选帮时间开学会给让很想别真太]/u.test(text)) return 'zh';
  if (/[a-z]{2}/i.test(text)) return 'en';
  if (/[\u4e00-\u9fff]/u.test(text) && !/研修|性格設定|確認|資料|予定|質問|会話/.test(text)) return 'zh';
  return ['en','zh'].includes(q.session?.lang) ? q.session.lang : 'ja';
}

const searchWords={
  快適さ:['quiet comfort rest crowd fatigue','安静 舒适 休息 拥挤 疲劳'],
  手軽さ:['simple steps easy minimal effortless','便捷 简单 步骤 省事'],
  即応性:['today immediate now start ready','今天 立即 马上 开始 现成'],
  実現性:['requirements feasible duration available','必要 可行 时间 条件 可用'],
  確実性:['official verified confirmed reliable deadline','官方 已确认 核实 可靠 截止'],
  費用対効果:['cost price free budget fee','费用 价格 免费 预算 元'],
  意外性:['novel unexpected unusual experiment alternative','新奇 意外 独特 实验 替代'],
  配慮:['accessible accessibility wheelchair captions inclusive','无障碍 轮椅 字幕 照顾'],
  発見:['history discovery background learn origin','历史 发现 背景 学习 起源'],
  余韻:['memorable finale sunset atmosphere scenery','难忘 结尾 日落 氛围 风景']
};
export function matchesAxis(axis,line) {
  return searchWords[axis].some((words,i)=>words.split(' ').some(w=>i ? line.includes(w) : new RegExp('\\b'+w+'\\b','i').test(line)));
}

export function signals(text) {
  const t=text.toLowerCase().replaceAll('’',"'");
  const s={};
  if (/too familiar|more formal|keep your distance|太亲密|别太熟|请正式|保持距离/.test(t)) s.distance=true;
  if (/more casual|less formal|随意一点|亲近一点/.test(t)) s.closer=true;
  if (/no (more )?jokes|stop joking|not funny|wasn't funny|别开玩笑|不要开玩笑|不好笑|别讲笑话/.test(t)) s.stopJokes=true;
  if (/jokes are (ok|fine)|joke again|可以开玩笑|恢复玩笑/.test(t)) s.allowJokes=true;
  if (/no (?:more )?suggestions|fewer suggestions|less advice|just listen|stop suggesting|少提建议|不要建议|别再建议|听我说就好/.test(t)) s.less=true;
  if (s.less) return s;
  if (s.stopJokes || s.distance || /\b(not|never|didn't|wasn't|don't|isn't|was not)\b|不喜欢|没用|不开心|不感谢|没帮|不有趣/.test(t)) return {...s,negative:true};
  if (/\bthanks?\b|thank you|helped|appreciate|谢谢|多谢|有帮助|帮大忙|太好了/.test(t)) s.warm=true;
  if (/hilarious|so funny|made me laugh|laughed|\b(lol|haha+)\b|好笑|笑死|哈哈|笑了/.test(t)) s.laugh=true;
  if (/more suggestions|suggest more|suggestion helped|多提建议|建议很有用/.test(t)) s.more=true;
  if (/love|enjoy|great|helped|worked|fun\b|useful|liked|喜欢|有用|有帮助|开心|很棒|有趣|好玩|真好|帮大忙/.test(t)){
    if (/detour|discover|explor|new perspective|绕路|探索|发现|新角度/.test(t)) s.success='explore';
    else if (/verif|fact.check|double.check|核实|确认|查证/.test(t)) s.success='steady';
    else if (/break|rest\b|slow pace|休息|慢慢/.test(t)) s.success='gentle';
    else if (/shortcut|simpl|fewer steps|简化|省事|捷径/.test(t)) s.success='simple';
  }
  return s;
}
export function normalizeRequest(q) {
  const lang=language(q);
  const out={...q,lang,persona:stable(q.persona),priority:stable(q.priority)};
  if (q.topic!==undefined) {
    const topic=stable(q.topic);
    out.topic=['研修','外食','旅行','買い物'].includes(topic) ? topic : q.topic;
  }
  if (q.event?.priority) out.event={...q.event,priority:stable(q.event.priority)};
  if (q.userText) {
    const inferred=signals(q.userText);
    out.signal={...inferred,...out.signal};
    if (inferred.negative) out.signal.negative=true;
  }
  if (q.options) out.options=q.options.map(o=>o.facts ? {...o,facts:Object.fromEntries(Object.entries(o.facts).map(([k,v])=>[stable(k),v]))}:o);
  return out;
}

const personaLines={
  聞き上手:[
    ['Take your time.','Hey, no rush.','That sounds exhausting. We can take it slowly.','Check for crowds and tiring steps','Make room for a break','Want a shorter version for a low-energy day?'],
    ['慢慢来。','嗯，不着急。','今天辛苦了。咱们先歇一会儿。','看看哪里拥挤、哪一步最累','留出休息时间','要不要再备一个省力的方案？']],
  応援団長:[
    ['Ready? Let’s go!','All right, first up!','Rough day? One tiny win is plenty.','Find what can start today','Draft a five-minute start','Want to give it five minutes right now?'],
    ['来，开动吧！','好，第一步！','今天不容易。迈出一小步就很棒了！','找今天就能开始的事','写出前五分钟的行动','要不要现在就试五分钟？']],
  参謀:[
    ['Here’s the key point.','In brief,','That was difficult. There’s no need to decide immediately.','Verify primary sources and exceptions','Compare evidence and gaps','Shall we keep a backup option?'],
    ['重点如下。','先说结论。','辛苦了。不必马上做决定。','核对一手资料与例外情况','对比依据和待确认项','需要保留一个备选方案吗？']],
  発明家:[
    ['Time for a little experiment.','Hear me out.','Ouch. Let’s call today a prototype.','Compare the usual route with an unexpected alternative','Try a reversible prototype','How about a tiny experiment we can undo?'],
    ['来做个小实验吧。','嘿，我有个点子。','哎，今天就当是试运行吧。','对照常规做法和意想不到的方案','设计可撤回的小实验','要不先试一小步，不合适就换回来？']],
  案内人:[
    ['May I suggest this?','Let me walk you through it.','Please take the time you need.','Check individual needs and access','Prepare a choice for the group','Would a short note for everyone help?'],
    ['请您参考。','我来为您介绍。','您辛苦了，按自己的节奏来就好。','了解每个人的需要和无障碍条件','准备可供选择的邀请文案','需要为大家准备一句温馨提示吗？']],
  探検家:[
    ['Something caught my eye.','Guess what I noticed.','That sounds hard. I’m here if you want to talk.','Look for overlooked history and perspectives','Surface an overlooked difference','Curious about the story behind it?'],
    ['有一点特别有意思。','你猜我发现了什么？','听起来真不容易。想聊的话，我在听。','查找容易忽略的背景和视角','指出容易忽略的差异','想知道背后的故事吗？']],
  職人:[
    ['Short version.','One thing.','You did enough. Rest.','Count required steps and total cost','Keep only essential steps','Save the steps as a template?'],
    ['简短说。','一件事。','已经很努力了。歇会儿。','核算必要步骤和总费用','只保留必要步骤','留个模板下次用？']],
  語り部:[
    ['Picture this.','Imagine the scene.','It’s been a long day. Let your shoulders drop.','Trace the sequence and its memorable moments','Plan backwards from the ending','Want to end with a one-line memory?'],
    ['想象一下这个画面。','让我们把镜头拉近。','漫长的一天过去了。放松一下肩膀吧。','梳理体验顺序和难忘的瞬间','从结尾倒推安排','最后用一句话记下今天，怎么样？']]
};
export function lines(profile,lang) {return personaLines[profile.name][lang==='en'?0:1];}
export function translatedPlan(policy,profile,goal,lang) {
  const i=lang==='en'?0:1;
  const [style,rhythm,,research,work]=lines(profile,lang);
  return {...policy,style,rhythm,research,work,habit:label(policy.habit,lang),
    axes:policy.axes.map(a=>label(a,lang)),queries:policy.axes.map(a=>goal+' '+searchWords[a][i])};
}
export function translatedView(view,profile,bond,lang) {
  return {...view,axis:label(view.axis,lang),trait:label(view.trait,lang),closeness:label(view.closeness,lang)};
}
export function translatedIntro(profile,bond,task,view,flags) {
  const en=task.lang==='en';
  if (flags.locked) return en?'Understood.':'好的，明白了。';
  if (flags.playful) return en?'Snacks are welcome at this meeting.':'这次作战会议可以带零食。';
  if (flags.flourish) return (en?{発見:'Let’s look at another angle.',確実性:'Let’s check the facts first.',快適さ:'We can take this slowly.',手軽さ:'Let’s keep it simple.'}:
    {発見:'换个角度看看吧。',確実性:'先核实一下。',快適さ:'咱们慢慢来。',手軽さ:'把步骤精简一下吧。'})[view.axis];
  return flags.greeting ? (en?['','Good to see you.','Let’s do this together.','Ready, partner?','We’ve got a good rhythm.']:['','又见面了。','咱们一起看看吧。','老搭档，开始吧。','咱们越来越默契了。'])[flags.level] : '';
}
// Apply explicit presentation settings even when no bond exists.
export function manualOpening(profile,task) {
  const i=task.lang==='en'?1:task.lang==='zh'?2:0;
  if(task.distance===1 || task.formal || profile.keepDistance || /^(敬語|formal|正式)$/i.test(task.tone??''))
    return ['承知しました。','Understood.','好的，明白了。'][i];
  if(task.tired || profile.mood && profile.mood!=='neutral') return undefined;
  if(task.energy===1) return '';
  if(task.energy===2) return ['要点です。','In brief.','简要说明。'][i];
  if(task.energy===4) return ['さあ、いこう。','Let’s get started.','开始吧。'][i];
  if(task.energy===5) return ['よし、いこう！','Let’s go!','出发吧！'][i];
}
export function localizedReply(profile,task) {
  const {lang,message,tired,serious,only}=task;
  if (serious || only || task.urgent) return {text:message,speech:message};
  const en=lang==='en', gap=en?' ':'';
  const [written,spoken,comfort]=lines(profile,lang);
  const lead=serious||only?'':tired?comfort:profile.growthIntro;
  const opening=manualOpening(profile,task);
  const prefix=opening ?? (lead||(profile.compactOpening?spoken:written));
  const voice=opening ?? (lead||spoken);
  const body=message.trim()+(/[.!?。！？…]$/.test(message.trim())?'':en?'.':'。');
  return {text:(prefix?prefix+'\n':'')+body,speech:(voice?voice+gap:'')+body.replace(/\n+/g,en?' ':'，')};
}

export function localizedDecision(result,profile,task) {
  const lang=task.lang,en=lang==='en';
  const plan=translatedPlan(result.policy,profile,task.goal,lang);
  const out={...result,policy:plan};
  if (!result.order.length) {
    const message=result.held.length ? (en?'Required details still need checking.':'还有必要条件待核实。') : (en?'No option meets the requirements.':'没有符合条件的选项。');
    return {...out,text:message,speech:message};
  }
  const axes=result.policy.axes;
  const candidates=result.order.map(n=>task.options.find(o=>o.name===n));
  const reason=item=>axes.map(k=>item.facts[k]).find(f=>f?.value>0)?.quote ?? (en?'Insufficient evidence':'依据不足');
  const unknown=en?'Unconfirmed':'未确认';
  const row=item=>[item.name,...axes.map(k=>item.facts[k]?.quote??unknown)];
  const [best]=candidates;
  out.work=result.work.map(({name,checkpoint,previousSuccess})=>{
    const item=candidates.find(o=>o.name===name),other=candidates.find(o=>o!==item);
    const steps=item.steps,first=steps[0],last=steps.at(-1);
    const body={
      聞き上手:[first,en?'Pause here for a break.':'在这里休息一下。',...steps.slice(1)],
      応援団長:[en?'First five minutes':'前五分钟',first],
      参謀:[[en?'Option':'候选',...plan.axes],row(item),...(other?[row(other)]:[])],
      発明家:[(en?'Try a small pilot of ':'先小范围试试')+first,...steps.slice(1)],
      案内人:[other?(en?'Which would you prefer, '+name+' or '+other.name+'?':'您更喜欢'+name+'还是'+other.name+'？'):(en?'Would '+name+' suit you?':name+'适合您吗？')],
      探検家:[name+' — '+reason(item),...(other?[other.name+' — '+reason(other)]:[])],
      職人:steps.filter(s=>!item.optional?.includes(s)),
      語り部:[(en?'Picture the ending — ':'想象最后一幕：')+last,steps.join(' → ')]
    }[profile.name];
    return {name,body,...(checkpoint?{checkpoint:plan.axes[0]+' — '+(item.facts[axes[0]]?.quote??unknown)}:{}),...(previousSuccess?{previousSuccess}:{})};
  });
  out.suggestion=result.suggestion ? lines(profile,lang)[5]+((task.initiative ?? profile.growthInitiative)>=4?(en?' Start with ':' 先从')+best.steps[0]+(en?'.':'开始。'):'') : null;
  const chosen=result.selected;
  const names=out.work.map(w=>w.name).join(en?', ':'、');
  const message=chosen ? (en?'My pick is '+chosen+'. ':'我推荐'+chosen+'。')+reason(best) :
    (en?'Tied on the available evidence: ':'根据现有资料，以下选项并列：')+names;
  const parts=[message];
  if(chosen && !best.facts[axes[0]]) parts.push(plan.axes[0]+' — '+unknown);
  if (result.policy.reuse && !result.work[0].checkpoint) parts.push((en?'Last time this worked: ':'上次有效的方法：')+result.policy.reuse);
  if(out.suggestion) parts.push(out.suggestion);
  const body=parts.map(v=>/[.?!。？！]$/.test(v)?v:v+(en?'.':'。')).join(en?' ':'');
  return {...out,...localizedReply(profile,{...task,message:body})};
}

export function menu(lang,markdown,detail=false) {
  if(!detail){
    if(lang==='ja') return markdown.split('<!-- start -->')[1].split('<!-- /start -->')[0].trim().slice(7,-3).trim();
    return lang==='en' ? `How would you like Muse to help?

Listener — Hear me out first
Strategist — Compare my options
Inventor — Suggest new ideas

Reply with a style, like “Strategist”.
Say “List” for all eight or “Quiz” for help choosing.` : `你希望 Muse 怎么帮你？

倾听者　先听我说
军师　　帮我比较方案
发明家　给我新点子

回复一个名称就能开始，比如“军师”。
想看全部八种性格就说“列表”，拿不准就说“测一测”。`;
  }
  if(lang==='ja') return markdown.split('<!-- menu -->')[1].split('<!-- /menu -->')[0].trim().slice(7,-3).trim();
  const en=lang==='en';
  const titles=en?['Personality','Energy','Humor','Initiative','Curiosity','Familiarity','Speaking style','How I refer to myself','What I call you','Personality growth']:
    ['基本性格','活力','幽默感','主动性','好奇心','亲近程度','说话方式','我的自称','怎么称呼你','性格成长'];
  const values=en?['Not set','3/5','2/5','3/5','3/5','3/5','Automatic','Automatic','Not set','Off']:
    ['未设置','3/5','2/5','3/5','3/5','3/5','随性格变化','随性格变化','未指定','关闭'];
  return [en?'Advanced settings':'详细设置',...titles.map((v,i)=>(i+1)+'. '+v+'  '+values[i]),
    en?'Ask for a settings summary or say “Resume my settings”.':'可以索取设置摘要，或说“恢复设置”。',
    en?'Choose a nickname. With growth on, try “lock initiative” or “unlock all traits”.':'可为搭档取名。开启成长后可说“锁定主动性”或“解锁全部性格参数”。',
    en?'Try “4 to 5”, “quiz” or “preview”. Say “apply” or “cancel”.':'可以说“把第4项调到5”“测一测”或“试试看”。说“确定”或“取消”。'].join('\n');
}
