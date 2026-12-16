// Fictional facts for one dinner. The actual skill asks Muse to gather evidence.
const places = [
  ['庭の灯', 3800, {快適さ:'静かな中庭席', 余韻:'庭のライトアップ', 配慮:'段差なし'}],
  ['港の台所', 2400, {即応性:'今すぐ入店可', 実現性:'当日受付', 費用対効果:'セット料金'}],
  ['白樺', 3200, {確実性:'公式の空席と料金を確認済み', 快適さ:'静かな個室', 費用対効果:'追加料金なし'}],
  ['逆さ時計', 3600, {意外性:'デザートから始まるコース', 実現性:'通常の順番も選択可'}],
  ['小春', 3000, {配慮:'段差なし・席の高さを選択可', 確実性:'席の事前指定可'}],
  ['蔵の奥', 2600, {発見:'地元の発酵文化を学べる', 意外性:'蔵の中で食事'}],
  ['駅前食堂', 1800, {手軽さ:'改札から徒歩一分', 費用対効果:'定食と飲み物込み', 即応性:'待ち時間五分'}],
  ['夕凪', 4000, {余韻:'食後に夕景を眺めるテラス', 快適さ:'静かな海側席', 発見:'港の歴史を紹介'}]
];
// A documented primary feature outranks a secondary one in this fixture only.
function dinner(action, budget, quiet, noExtras) {
  const [name, research, first, second, work, extra] = action;
  const axes = [...new Set([...(quiet ? ['快適さ'] : []), first, second])];
  const pool = places.filter(([,price]) => price <= budget);
  const rank = (place, axis) => {
    const i = Object.keys(place[2]).indexOf(axis);
    return i < 0 ? 0 : 3-i;
  };
  pool.sort((a,b) => {
    for (const axis of axes) {
      const delta = rank(b,axis)-rank(a,axis);
      if (delta) return delta;
    }
    return a[1]-b[1];
  });
  const [best, next] = pool;
  const search = (quiet ? '静かな席を先に確認。' : '') + research;
  if (!best) return {search, result:'予算内の候補なし', output:'上限を維持し、別の候補を探す。', extra:''};
  const [place,price,facts] = best;
  const evidence = axes.map(axis => facts[axis]).find(Boolean);
  const reason = (quiet && !facts.快適さ ? '静かさは未確認。' : '') +
    (evidence || '優先条件の裏付けがなく予算内の最安候補');
  const output = {
    聞き上手: '移動を一つ減らし、集合も食事も'+place+'で。食後はその場でひと休み。',
    応援団長: '誘い文の下書き「今日、'+place+'で一緒にごはんどう？ 一人'+price+'円だよ」',
    参謀: pool.slice(0,2).map(([n,p,f])=>n+' '+p+'円・'+(f.確実性||'席の確保は未確認')).join(' ／ '),
    発明家: 'いつもの一品をお互いに選ぶ一品に交換。苦手なものは先に伝え合う。',
    気配り上手: next ? '「'+place+'と'+next[0]+'なら、どちらが過ごしやすそうですか？」' : '「'+place+'で、席の希望はありますか？」',
    探検家: next ? place+'は'+Object.values(facts)[0]+'。一方、'+next[0]+'は'+Object.values(next[2])[0]+'。' : Object.values(facts)[0],
    職人: place+'に直接集合 → 食事 → 現地解散。',
    語り部: facts.余韻 ? '集合 → 食事 → '+facts.余韻+'で締めくくる。' : '集合 → 食事 → 今日の一番おいしかった一皿を話して帰る。'
  }[name];
  const suggestion = {
    聞き上手: '疲れていたら、食後の予定を省いてお店で解散にしようか。',
    応援団長: '今のうちに、集合できる時刻だけ二人で決めちゃおう！',
    参謀: next ? '満席に備えて、'+next[0]+'も第二候補に残しますか？' : '出発前に空席を確認すると安心です。',
    発明家: '最初の一口だけ、目を閉じて食材を当てっこしてみる？',
    気配り上手: '「苦手な食材があれば教えてください」と添えましょうか。',
    探検家: '気に入った一皿があったら、名前の由来を聞いてみる？',
    職人: '次回用のメモに「店名、予算、集合場所」の三つを残そう。',
    語り部: '帰り道に、今日の夕食にタイトルをつけてみませんか。'
  }[name];
  return {search, result:place+'・'+price+'円｜'+reason, output,
          extra:noExtras ? '' : extra+'。'+suggestion};
}
