import {matchesAxis,localizedReply,manualOpening} from './language.mjs';
// Runs unchanged in Node and in the offline page. No network or TTS access.
export function readProfiles(markdown) {
  const table = section => section.split('\n').filter(x => x.startsWith('| ')).slice(1)
    .map(line => line.slice(1,-1).split('|').map(x => x.trim()));
  const actions = table(markdown.split('<!-- actions -->')[1].split('<!-- /actions -->')[0]);
  const styles = table(markdown.split('## 8人の返し方')[1]);
  return actions.map(([name, research, first, second, work, extra]) => {
    const [,style,,rhythm] = styles.find(row => row[0] === name);
    return {name,research,first,second,work,extra,style,rhythm};
  });
}

const terms = new Map([
  ['快適さ', /静か|混雑|負担|休憩|疲れ|余裕|快適/],
  ['手軽さ', /手順|準備不要|工程|徒歩|ワンクリック|最短|省略/],
  ['即応性', /すぐ|今日|即日|今から|開始|初回/],
  ['実現性', /必要|所要|準備|対応|条件|実行/],
  ['確実性', /公式|確認|確定|保証|例外|検証|期限/],
  ['費用対効果', /円|費用|総額|無料|料金|コスト/],
  ['意外性', /逆に|別の|意外|珍し|初めて|実験|ユニーク/],
  ['配慮', /配慮|段差|字幕|子ども|希望|相談|車いす/],
  ['発見', /歴史|背景|発見|由来|学べ|仕組み|理由/],
  ['余韻', /夕景|景色|最後|締め|結び|記念|思い出/]
]);
function check(ok, message) {
  if (!ok) throw new Error(message);
}
function string(value) {
  return typeof value === 'string' && !!value.trim();
}
function priorities(profile, preference, task) {
  const curiosity=task.curiosity;
  const traditional=curiosity===1 ? '確実性' : undefined;
  const alternative=curiosity===5 ? '意外性' : curiosity===4 ? '発見' : curiosity===2 ? '確実性' : undefined;
  const axes = [task.priority, preference.priority, traditional,
    curiosity===undefined ? profile.growthAxis ?? undefined : undefined,
    profile.first, profile.second, alternative]
    .filter(x => x !== undefined && x !== '');
  for (const axis of axes) check(terms.has(axis), '未対応の優先軸です');
  return [...new Set(axes)];
}

// Only explicit feedback can change state. Callers scope it by owner and task.
export function learn(previous = {}, event) {
  if (event.forget === true) return {};
  const next = {...previous};
  if (event.priority !== undefined) {
    check(terms.has(event.priority), '不明な優先軸です');
    if (next.priority !== event.priority) {
      delete next.routine;
      next.priority = event.priority;
      next.successes = 0;
    }
  }
  if (event.suggest !== undefined) {
    check(typeof event.suggest === 'boolean', 'suggest は真偽値です');
    next.suggest = event.suggest;
  }
  if (event.helped !== undefined) check(typeof event.helped === 'boolean','helped は真偽値です');
  if (event.helped === true) {
    check(next.priority, '役立った判断軸を指定してください');
    next.successes = Math.min(2, (next.successes || 0) + 1);
  }
  if (event.routine !== undefined) {
    check(typeof event.routine === 'string' && event.routine.length <= 80 && !/[\r\n]/.test(event.routine),
      '成功した工夫は80文字以内の一行にしてください');
    if (event.routine.trim()) {
      check(event.helped === true, '本人が役立ったと認めた方法だけを保存してください');
      next.routine = event.routine.trim();
    } else delete next.routine;
  }
  return next;
}

export function plan(profile, task, preference = {}) {
  check(string(task.goal), '目的を入力してください');
  const axes = priorities(profile, preference, task);
  const usingPreference = preference.priority === axes[0];
  const initiative=task.initiative ?? profile.growthInitiative ?? 3;
  const established = preference.successes >= 2 && usingPreference;
  return {
    axes, research:profile.research,
    reuse:usingPreference && !task.only && !task.serious && !task.urgent ? preference.routine : undefined, work:profile.work, style:profile.style, rhythm:profile.rhythm,
    queries:axes.map(axis => [task.goal,axis,...terms.get(axis).source.split('|').slice(0,3)].join(' ')),
    habit: preference.priority && !usingPreference ? '今回の指定' : established ? '定着' : preference.successes ? '前回好評' : preference.priority ? '指定あり' : '初回',
    suggest: !task.urgent && !task.only && !task.serious &&
      (task.suggest ?? (initiative>=3 && (preference.suggest ?? true))) === true
  };
}

// Retrieve actual passages, not conclusions. A mention is never a positive vote.
export function collect(plan, documents) {
  const hits = [];
  const seen = new Set();
  for (const axis of plan.axes) {
    for (const {source,text} of documents) {
      check(string(source) && string(text), '資料名と本文が必要です');
      text.split(/\r?\n/).forEach((line,i) => {
        const id = JSON.stringify([source,i,line]);
        if (!seen.has(id) && (terms.get(axis).test(line) || matchesAxis(axis,line))) {
          hits.push({axis,source,line:i+1,quote:line.trim()});
          seen.add(id);
        }
      });
    }
  }
  return hits;
}

function compare(axes, a, b) {
  for (const axis of axes) {
    const difference = (b.facts[axis]?.value ?? 0) - (a.facts[axis]?.value ?? 0);
    if (difference) return difference;
  }
  return 0;
}

function evidence(item, axes) {
  const axis = axes.find(key => item.facts[key]?.value > 0);
  return axis ? item.facts[axis].quote : '優先条件を裏付ける情報は不足';
}

function makeWork(name, best, other, axes, goal) {
  const a = best.name, b = other?.name;
  const why = evidence(best,axes);
  const first = best.steps[0], last = best.steps.at(-1);
  const alternative = other ? evidence(other,axes) : null;
  const row = item => [item.name,...axes.map(key => item.facts[key]?.quote ?? '未確認')];
  switch (name) {
    case '聞き上手': return [first, ...(best.steps.length>1 ? ['ここで一度休む',...best.steps.slice(1)] : ['ここまでで一区切り'])];
    case '応援団長': return ['最初の5分のメモ', '目標は「'+goal+'」。まず「'+first+'」に着手。途中でも5分で区切ろう！'];
    case '参謀': return [['候補',...axes],row(best),...(other ? [row(other)] : [])];
    case '発明家': return ['試作案', ...best.steps.map((step,i) => i===0 ? '「'+step+'」を小規模に一回だけ試す' : step)];
    case '気配り上手': return [other ? '「'+a+'」は'+why+'。「'+b+'」は'+alternative+'。どちらがご希望に近いですか？' : '「'+a+'」はいかがですか。'+why+'。'];
    case '探検家': return [a+'で注目したい点は、'+why+'。',other ? b+'の場合は、'+alternative+'。' : '別の視点で見るなら、'+axes.at(-1)+'はどうだろう？'];
    case '職人': return best.steps.filter(step => !best.optional?.includes(step));
    case '語り部': return ['最後に「'+last+'」を迎える流れ',best.steps.join(' → ')];
    default: throw new Error('未登録の相棒です');
  }
}

const openings = {
  聞き上手:['今日はしんどかったね。ひと息ついてからでいいよ。','いちばん楽に進められそうなのは','まずはね、'],
  応援団長:['うまくいかない日もあるよ。小さく始めよう！','最初の一歩は','よし、'],
  参謀:['大変でしたね。今すぐ決めなくて大丈夫です。','第一候補は','結論からお伝えします。'],
  発明家:['それはこたえるね。今日は、試作品で十分だよ。','ちょっと試したいのは','ひとつ、面白い案があるよ。'],
  気配り上手:['お疲れさまでした。ご自身のペースを大切にしましょう。','おすすめは','では、ご案内します。'],
  探検家:['そっか。何が一番しんどかったか、話したくなったら聞かせてね。','気になったのは','ねえ、'],
  職人:['よく持ちこたえた。今日はここまででもいい。','候補は','ひとつだけ。'],
  語り部:['長い一日だったね。今は、肩の力を抜く時間にしよう。','思い浮かんだのは','こんな流れはどうかな。']
};

export function respond(profile, task) {
  const {message, tired=false, serious=false, only=false, familiar=false}=task;
  check(string(message), '伝える本文が必要です');
  if (only || serious || task.urgent) return {text:message,speech:message};
  if (task.lang && task.lang!=='ja') return localizedReply(profile,task);
  const [support,,spoken] = openings[profile.name];
  const lead = serious || only ? '' : tired ? support : familiar ? 'いつもの進め方で。' : '';
  const written = {
    聞き上手:'ひとつ、伝えておくね。',応援団長:'これだけ押さえておこう！',参謀:'要点をお伝えします。',
    発明家:'ここ、付箋を貼っておこう。',気配り上手:'こちらをご確認ください。',探検家:'ここに注目してみて。',職人:'要点だけ。',語り部:'覚えておきたいのは、このひと言。'
  }[profile.name];
  const manual=manualOpening(profile,task);
  const personal = tired ? '' : profile.growthIntro;
  const prefix = manual ?? (personal || lead || (profile.compactOpening ? spoken : written));
  const ending = /[。！？!?]$/.test(message) ? '' : '。';
  return {
    text:(prefix ? prefix+'\n' : '')+message+ending,
    speech:(manual ?? (personal || lead || spoken))+message.replace(/\n+/g,'。').replace(/。。+/g,'。')+ending
  };
}

export function decide(profile, task, preference = {}) {
  const policy = plan(profile,task,preference);
  const {axes} = policy;
  const required = task.required ?? [];
  check(Array.isArray(required) && required.every(string), '必須条件を配列で指定してください');
  check(Array.isArray(task.options), '候補を配列で指定してください');
  const held = [], excluded = [], eligible = [];
  const names = new Set();
  for (const item of task.options) {
    check(string(item.name) && !names.has(item.name), '候補名は重複できません');
    names.add(item.name);
    const checks = required.map(k => Object.hasOwn(item.checks ?? {}, k) ? item.checks[k] : undefined);
    if (checks.includes(false)) {excluded.push(item.name); continue;}
    if (checks.some(v => v !== true)) {held.push(item.name); continue;}
    check(item.facts && Array.isArray(item.steps) && item.steps.length && item.steps.every(string), '根拠と作業手順が必要です');
    check(!item.optional || (Array.isArray(item.optional) && item.steps.some(s=>!item.optional.includes(s))), '必須手順を残してください');
    for (const [axis,fact] of Object.entries(item.facts)) {
      check(terms.has(axis) && [-1,0,1].includes(fact?.value) && string(fact.quote) && string(fact.source), '評価には判断軸、出典、根拠、-1/0/1 が必要です');
    }
    eligible.push(item);
  }
  eligible.sort((a,b)=>compare(axes,a,b));
  const [best,other] = eligible;
  const base = {policy,held,excluded,order:eligible.map(o=>o.name)};
  if (!best) return {...base, ...respond(profile,{message: held.length ? '必須条件の確認が必要です。' : '条件に合う候補がありません。',only:true}), suggestion:null};
  const tied = eligible.filter(item => compare(axes,best,item)===0);
  const candidates = tied.map(item=>item.name).join('、');
  const why = evidence(best,axes);
  const intro = tied.length>1 ? '同順位の候補は'+candidates : openings[profile.name][1]+best.name;
  const reason = tied.length>1 ? '違いを判断する材料が足りません' : why;
  const unknown = axes.filter(key=>!best.facts[key]);
  const message = intro+'。'+reason.replace(/。$/,'')+
    (unknown.includes(axes[0]) ? '。'+axes[0]+'は未確認です' : '');
  const suggestions = {
    聞き上手:'今日は「'+best.steps[0]+'」だけで区切ってみる？',
    応援団長:'「'+best.steps[0]+'」に今から5分だけ使ってみようか！',
    参謀:other ? best.name+'が難しい場合に備え、'+other.name+'も控えに残しますか？' : '「'+best.name+'」の前提条件をもう一度確認しますか？',
    発明家:'「'+best.steps[0]+'」の前後を比べて、合わなければ戻すのはどう？',
    気配り上手:'「'+best.name+'」で気になる点を事前に伺いましょうか。',
    探検家:'「'+best.name+'」の背景も少し掘ってみる？',
    職人:'次も使うなら「'+best.steps.join(' → ')+'」をひな形にしよう。',
    語り部:'「'+best.steps.at(-1)+'」のあとに、印象に残ったことを一行だけ書いてみない？'
  };
  const suggestion = policy.suggest && !task.serious && tied.length===1 ?
    suggestions[profile.name] + ((task.initiative ?? profile.growthInitiative)>=4 ? ' 最初の一歩は「'+best.steps[0]+'」。' : '') : null;
  const work = tied.map(item=>({name:item.name,body:makeWork(profile.name,item,eligible.find(x=>x!==item),axes,task.goal)}));
  const routine = policy.habit === '定着' && !task.only && !task.serious && !task.urgent;
  if (policy.reuse) {
    for (const item of work) item.previousSuccess = policy.reuse;
  }
  if (routine) {
    // Bring the proven criterion forward without repeating a setup question.
    for (const item of work) {
      const fact = eligible.find(x=>x.name===item.name).facts[axes[0]];
      item.checkpoint = axes[0]+'の確認：'+(fact?.quote ?? '未確認。先に確認する');
    }
  }
  return {...base, selected:tied.length===1 ? best.name : null,
    sources:eligible.map(item=>({name:item.name,facts:item.facts})),
    work,
    suggestion, ...respond(profile,{...task,message:message+
      (policy.reuse && !routine ? '。前にうまくいった工夫は「'+policy.reuse+'」' : '')+
      (suggestion?'。'+suggestion:''),familiar:routine})};
}
