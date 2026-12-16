// The original storage keys stay stable across UI languages and upgrades.
const aliases = {
  聞き上手:['Listener','倾听者','ナギ','Nagi','小凪'],応援団長:['Coach','助威队长','ハル','Haru','小春'],参謀:['Strategist','军师','レイ','Rei','玲'],発明家:['Inventor','发明家','コハク','Kohaku','琥珀'],
  気配り上手:['Guide','向导','スミレ','Sumire','小堇','案内人'],探検家:['Explorer','探险家','ソラ','Sora','小空'],職人:['Maker','匠人','ツキ','Tsuki','小月'],語り部:['Storyteller','讲述者','アオ','Ao','小青'],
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
  if(q.session?.lang==='ja' && /^[一-龯々]+$/u.test(text)) return 'ja';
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
  気配り上手:[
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
      気配り上手:[other?(en?'Which would you prefer, '+name+' or '+other.name+'?':'您更喜欢'+name+'还是'+other.name+'？'):(en?'Would '+name+' suit you?':name+'适合您吗？')],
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
    return lang==='en' ? `How would you like to get started?

1  Take a quiz — compare five pairs of replies
2  Pick a style — choose from eight ways to help

Reply 1 or 2.` : `想怎么开始？

1  测一测，回答五道题，选出喜欢的回复
2  自己选，从八种帮助方式中挑一种

回复 1 或 2 即可。`;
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

// Stateless, replayable setup. Only the next question leaves the tool.
const styleKeys=['聞き上手','応援団長','参謀','発明家','気配り上手','探検家','職人','語り部'];
// Keep display descriptions separate from stable profile and storage keys.
const characterTraits=[
  ['穏やかで、じっくり話を聞く','話をじっくり聞いて','相手の話に耳を傾ける'],
  ['明るく、前向きに励ます','明るく励まして','そっと背中を押す'],
  ['冷静で、筋道を立てて考える','落ち着いて状況を整理して','筋道を立てて考える'],
  ['遊び心があり、発想が自由な','遊び心を交えて','自由な発想で考える'],
  ['思いやりがあり、さりげなく気を配る','相手の気持ちをくんで','さりげなく気を配る'],
  ['好奇心旺盛で、新しいことが好きな','好奇心を持って','新しいことを一緒に探す'],
  ['口数が少なく、要点を大切にする','言葉を絞って','大事なところだけ伝える'],
  ['感受性が豊かで、言葉を大切にする','気持ちに寄り添って','情景が浮かぶように話す']
];
export function characterDescription(primary,secondary){
  const first=characterTraits[styleKeys.indexOf(primary)];
  const second=characterTraits[styleKeys.indexOf(secondary)];
  return (second?first[1]+'、'+second[2]:first[0])+'タイプ';
}
const presets=[[2,2,1,3,4],[5,3,5,3,5],[2,1,4,2,2],[4,5,4,5,4],[3,2,3,2,2],[4,3,4,5,3],[1,1,2,1,2],[3,3,2,4,4]];
const setupAxes=['energy','humor','initiative','curiosity','distance'];
const setupExamples={
  ja:[
    ['予定が決まったとき、どんなノリがいい？','じゃあ、明日は10時に集合だね。','よし、明日は10時集合！ 楽しみだね！'],
    ['「また寝坊した」と言ったら？','大丈夫？ まず出発時間を確認しよう。','お布団、今日も強かったね。何時に出れば間に合う？'],
    ['「旅行に行きたいな」と言ったら？','いいね。どんな旅がしたい？','いいね。行き先を3つ選んで、予算も比べようか？'],
    ['休日の過ごし方を相談するなら？','いつものカフェでのんびりする？','行ったことのない駅で降りて、散歩してみる？'],
    ['一日が終わったとき、どのくらい親しく話してほしい？','今日もお疲れさまでした。ゆっくり休んでくださいね。','今日もおつかれ！ あとはのんびりしよ。']
  ],
  en:[
    ['When a plan is set, how upbeat should I sound?','See you at ten tomorrow.','Ten tomorrow! Can’t wait!'],
    ['You overslept. How playful should I be?','Are you okay? Let’s check the time.','The blankets won again! When do you need to leave?'],
    ['You want a trip. How much should I suggest?','What kind of trip sounds good?','Want three destinations with a budget comparison?'],
    ['How adventurous should weekend ideas be?','Your usual café?','Explore a neighborhood you’ve never visited?'],
    ['How familiar should I sound after a long day?','I hope you have a restful evening.','You made it! Time to kick back.']
  ],
  zh:[
    ['约好时间时，你喜欢哪种语气？','那就明天十点见。','好耶！明天十点见，真期待！'],
    ['你说“又睡过头了”，希望我怎么回？','还好吗？先看看几点要出门。','被窝今天又赢了！几点出门还来得及？'],
    ['你说想旅行，希望我怎么接话？','想去哪里玩？','要不要我选三个地方，再比比预算？'],
    ['周末想放松一下，你喜欢哪种建议？','去常去的咖啡馆坐坐？','找个没去过的小街区逛逛？'],
    ['忙了一天，你喜欢多亲近的语气？','今天辛苦了，请好好休息。','辛苦啦！接下来咱们放松一下吧。']
  ]
};
export function setupStep(lang,source,answers=[]){
  if(!Array.isArray(answers)) throw Error('Expected answers');
  const tr=(ja,en,zh)=>({ja,en,zh})[lang];
  const help=tr(['まず話を聞く','元気づけて背中を押す','根拠を比べて整理する','ユニークな案を出す','みんなの事情に合う案を考える','知らないものを一緒に探す','手間を減らして短くまとめる','情景が浮かぶように伝える'],
    ['Hear you out','Cheer you on','Compare evidence','Invent alternatives','Consider everyone’s needs','Explore new things','Simplify the work','Bring a scene to life'],
    ['先听你说','为你打气','比较依据','提出新点子','照顾大家的需要','探索新事物','精简步骤','生动地讲述']);
  const styles=styleKeys.map((key,i)=>lang==='ja'?characterDescription(key):help[i]+' · '+label(key,lang));
  const scale=tr('1〜5で選んでね。1に近いほど上の例、5に近いほど下の例。3は中間だよ。','1 favors the first, 5 the second. 3 is in between.','1 偏向上面，5 偏向下面，3 居中。');
  let pos=0;
  const draft={settings:{},growth:false};
  function ask(key,text,choices){
    const raw=answers[pos++];
    const value=typeof raw==='string' && /^[1-8]$/.test(raw.trim().normalize('NFKC')) ? Number(raw.trim().normalize('NFKC')) : raw;
    if(!Number.isInteger(value)||value<1||value>choices.length)
      throw {key,text,choices,invalid:value!==undefined};
    return value;
  }
  try{
    const route=ask('route',menu(lang,source),['1','2']);
    const pick=()=>ask('style',tr('どんな性格がいい？','How can I help?','希望我怎么帮你？'),styles)-1;
    let chosen=route===2?pick():null;
    for(const [i,[title,left,right]] of setupExamples[lang].entries()){
      const text=(i+1)+'/5　'+title+'\n\n1　'+left+'\n5　'+right+'\n\n'+scale;
      if(answers[pos]==='default'){
        draft.settings[setupAxes[i]]=[3,2,3,3,3][i];
        pos++;
      }else draft.settings[setupAxes[i]]=ask(setupAxes[i],text,['1','2','3','4','5']);
    }
    if(route===1){
      const scores=presets.map(row=>row.reduce((sum,v,i)=>sum+(v-draft.settings[setupAxes[i]])**2,0));
      chosen=scores.indexOf(Math.min(...scores));
      const accept=ask('match',tr('こんな性格はどう？','Does this sound right?','这种方式合适吗？')+'\n'+styles[chosen],tr(['これで進む','ほかの候補を見る'],['Continue','See other styles'],['继续','看看其他类型']));
      if(accept===2) chosen=pick();
    }
    draft.persona=label(styleKeys[chosen],lang);
    const auto=tr('おまかせ','Automatic','自动');
    const tones=tr([auto,'敬語','タメ口','関西弁'],[auto,'Formal','Casual','Conversational'],[auto,'正式','随意','口语']);
    const tone=tones[ask('tone',tr('話し方はどうする？','Which speaking style?','喜欢哪种语气？'),tones)-1];
    if(tone!==auto) draft.settings.tone=tone;
    const pronouns=tr([auto,'私','僕','俺','うち'],[auto,'I','We'],[auto,'我','咱们']);
    const pronoun=pronouns[ask('firstPerson',tr('Museは自分のことを何て言う？','How should Muse refer to itself?','Muse 怎么自称？'),pronouns)-1];
    if(pronoun!==auto) draft.settings.firstPerson=pronoun;
    const address=ask('address',tr('あなたをどう呼ぶ？','How should I address you?','怎么称呼你？'),tr(['呼び名なし','呼び名を入力'],['No name','Enter a nickname'],['不用称呼','输入昵称']));
    if(address===2){
      const name=answers[pos++];
      if(typeof name!=='string'||!name.trim()||name.length>64||/[\x00-\x1f]/.test(name))
        return {key:'nickname',text:tr('呼んでほしい名前だけ教えてね。','Enter your preferred nickname.','请输入昵称。'),choices:[],invalid:name!==undefined};
      draft.settings.address=name.trim();
    }
    draft.growth=ask('growth',tr('この会話で、反応に合わせて提案や口調を変えていく？ 会話の外には保存しないよ。','Adapt to feedback in this chat only?','在本次对话中根据反馈调整建议和语气吗？'),tr(['成長オフ','成長オン'],['Keep as is','Enable growth'],['保持不变','开启成长']))===2;
    const titles=tr(['元気さ','冗談','提案','冒険','親しさ'],['Energy','Humor','Initiative','Curiosity','Familiarity'],['活力','幽默','主动性','好奇心','亲近度']);
    const summary=[styles[chosen],setupAxes.map((k,i)=>titles[i]+' '+draft.settings[k]).join(' · '),tr('話し方 ','Tone ','语气 ')+tone+' · '+tr('一人称 ','Pronoun ','自称 ')+pronoun+' · '+tr('呼び名 ','Address ','称呼 ')+(draft.settings.address??tr('なし','None','无')),draft.growth?tr('成長オン','Growth on','成长开启'):tr('成長オフ','Growth off','成长关闭')].join('\n');
    const ok=ask('review',summary+'\n\n'+tr('この設定で始める？','Use these settings?','使用这些设置吗？'),tr(['決定','キャンセル'],['Apply','Cancel'],['确定','取消']));
    return ok===1?{key:'done',text:summary,choices:[],config:draft}:{key:'cancelled',text:tr('設定は変えていないよ。','Nothing changed.','设置未更改。'),choices:[]};
  }catch(step){if(!step.key)throw step;return step;}
}
