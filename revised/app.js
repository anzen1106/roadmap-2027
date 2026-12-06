/* 2027年 自分らしく生きるためのロードマップ作成会 — ワークシートアプリ
 * 依存なしの静的アプリ。入力内容はこの端末（localStorage）にのみ保存されます。
 */
(() => {
  "use strict";

  const STORAGE_KEY = "roadmap2027-revised:v1";
  // 埋め込み（共有リンク）版では印刷・ファイル保存ができないため、該当ボタンを隠す
  const EMBED = !!window.ROADMAP_EMBED;

  const AREAS = [
    "仕事・活動", "お金", "からだ・健康", "こころ",
    "家族・パートナー", "友人・つながり", "学び・成長", "遊び・趣味",
  ];

  const VALUES = [
    "自由", "安心", "健康", "家族", "愛情", "友情", "成長", "挑戦",
    "誠実", "感謝", "優しさ", "楽しさ", "ユーモア", "創造性", "美しさ", "自然",
    "冒険", "学び", "貢献", "思いやり", "自立", "調和", "落ち着き", "余白",
    "好奇心", "丁寧さ", "情熱", "信頼", "ありのまま", "つながり", "豊かさ", "遊び心",
    "勇気", "達成", "表現", "ていねいな暮らし",
  ];
  const MAX_VALUES = 5;
  const MAX_FOCUS = 2; // ③で「ありたい姿」を書く分野の数

  const WISH_COUNT = 10; // 5分で書ける目安

  // 全体 約75分：はじめに5 → ①15 → ②18 → ③30 → ロードマップ6（カード作り）
  const STEPS = [
    { key: "intro", label: "はじめに", time: "5分" },
    { key: "reflect", label: "① ふりかえる", time: "15分" },      // ワーク10分＋シェア5分
    { key: "values", label: "② 大切にしたいこと", time: "18分" }, // ワーク12分＋シェア6分
    { key: "future", label: "③ 2027年の私", time: "30分" },       // ワーク24分＋シェア6分
    { key: "roadmap", label: "ロードマップ", time: "6分" },
  ];

  const defaultState = () => ({
    step: 0,
    visited: [0],
    name: "",
    reflect: { joy: "", effort: "", hard: "", learned: "", thanks: "" },
    wheelNow: Object.fromEntries(AREAS.map((a) => [a, 5])),
    wheelFuture: Object.fromEntries(AREAS.map((a) => [a, 7])),
    customValues: [],
    values: [],          // 選んだ順＝大切な順
    valueWhy: {},        // 価値観名 → 理由
    valueMoment: "",
    valueScore: {},      // 価値観名 → いま大切にできている度 0〜10
    valueGap: "",
    wishes: Array(WISH_COUNT).fill(""),
    future: { theme: "", day: "", letter: "", areas: Object.fromEntries(AREAS.map((a) => [a, ""])) },
    action: { declaration: "" }, // 2027年の宣言（③の最後）
   cardBg: 0,
    cardPhrase: "",       // カードの大きな見出し（Claude が考えたことば、または自分で直したもの）
    phraseIdeas: [],      // 候補 [{phrase, why}]
    phraseKey: "",        // 候補をつくったときの入力内容（変わったら作り直す）
    phraseOffset: 0,      // 「別の案」で何番目の候補まで進んだか
    sharePassed: [],      // シェアタイムを終えて先へ進んだステップ
    focusAreas: [],       // ③で「特に気になる」と選んだ分野（2つまで）
    focusInit: false,     // 初回に①の低い分野を選んでおいたか
  });

  // ---------- storage ----------
  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      return merge(defaultState(), JSON.parse(raw));
    } catch (_) {
      return defaultState();
    }
  }
  function merge(base, data) {
    if (!data || typeof data !== "object") return base;
    for (const k of Object.keys(base)) {
      if (!(k in data)) continue;
      const b = base[k], d = data[k];
      if (b && typeof b === "object" && !Array.isArray(b) && d && typeof d === "object" && !Array.isArray(d)) {
        base[k] = merge(b, d);
        // keep extra keys in free-form maps (e.g. valueWhy)
        for (const dk of Object.keys(d)) if (!(dk in base[k])) base[k][dk] = d[dk];
      } else if (Array.isArray(b) ? Array.isArray(d) : typeof b === typeof d || b === null) {
        base[k] = d;
      }
    }
    return base;
  }
  let saveTimer = null;
  function save() {
    clearTimeout(saveTimer);
    saveTimer = setTimeout(() => {
      try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch (_) { /* storage unavailable */ }
    }, 250);
  }

  let state = load();
  // 以前の27個版で保存した人：書いた分は残し、空の欄だけ20個まで減らす
  while (state.wishes.length > WISH_COUNT && !String(state.wishes[state.wishes.length - 1] ?? "").trim()) state.wishes.pop();
  while (state.wishes.length < WISH_COUNT) state.wishes.push("");

  // ---------- helpers ----------
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const getPath = (path) => path.split(".").reduce((o, k) => (o == null ? o : o[k]), state);
  const setPath = (path, val) => {
    const keys = path.split(".");
    const last = keys.pop();
    const obj = keys.reduce((o, k) => (o[k] ??= {}), state);
    obj[last] = val;
  };
  const allValues = () => [...VALUES, ...state.customValues];

  function field(path, { label, hint = "", placeholder = "", rows = 3, input = false, type = "text", cls = "" } = {}) {
    const v = esc(getPath(path));
    const id = "f-" + path.replace(/\W/g, "-");
    const lab = label ? `<label class="q" for="${id}">${label}${hint ? `<small>${hint}</small>` : ""}</label>` : "";
    return input
      ? `${lab}<input type="${type}" id="${id}" class="${cls}" data-k="${path}" placeholder="${esc(placeholder)}" value="${v}">`
      : `${lab}<textarea id="${id}" class="${cls}" data-k="${path}" rows="${rows}" placeholder="${esc(placeholder)}">${v}</textarea>`;
  }

  let toastTimer;
  function toast(msg) {
    let el = $(".toast");
    if (!el) { el = document.createElement("div"); el.className = "toast"; el.setAttribute("role", "status"); document.body.appendChild(el); }
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 1800);
  }

  // ---------- radar chart ----------
  function radarSVG({ showFuture = true, size = 320 } = {}) {
    const c = size / 2, r = size / 2 - 52, n = AREAS.length;
    const pt = (i, v) => {
      const a = -Math.PI / 2 + (i * 2 * Math.PI) / n;
      return [c + Math.cos(a) * r * (v / 10), c + Math.sin(a) * r * (v / 10)];
    };
    const poly = (vals) => vals.map((v, i) => pt(i, v).map((x) => x.toFixed(1)).join(",")).join(" ");
    let g = "";
    for (const lv of [2, 4, 6, 8, 10]) g += `<polygon class="grid" points="${poly(AREAS.map(() => lv))}"/>`;
    AREAS.forEach((a, i) => {
      const [x, y] = pt(i, 10);
      g += `<line class="axis" x1="${c}" y1="${c}" x2="${x.toFixed(1)}" y2="${y.toFixed(1)}"/>`;
      const [lx, ly] = pt(i, 12.6);
      const anchor = Math.abs(lx - c) < 4 ? "middle" : lx > c ? "start" : "end";
      g += `<text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}">${esc(a)}</text>`;
    });
    if (showFuture) g += `<polygon class="area future" points="${poly(AREAS.map((a) => state.wheelFuture[a]))}"/>`;
    g += `<polygon class="area" points="${poly(AREAS.map((a) => state.wheelNow[a]))}"/>`;
    return `<svg class="radar" viewBox="-56 0 ${size + 112} ${size}" role="img" aria-label="人生の満足度チャート">${g}</svg>`;
  }

  function sliders(key) {
    return AREAS.map((a) => `
      <div class="slider-row">
        <span>${esc(a)}</span>
        <input type="range" min="0" max="10" step="1" value="${state[key][a]}" data-wheel="${key}" data-area="${esc(a)}" aria-label="${esc(a)}">
        <output>${state[key][a]}</output>
      </div>`).join("");
  }

  function legend() {
    return `<div class="legend"><span><i style="background:var(--accent)"></i>いまの私</span><span><i style="background:var(--leaf)"></i>2027年の私</span></div>`;
  }

  // ---------- ふりかえりメモ（前のワークの答えを次のワークにつなげる） ----------
  const clip = (s, n = 40) => { s = String(s ?? "").trim().replace(/\s*\n\s*/g, " ／ "); return s.length > n ? s.slice(0, n) + "…" : s; };
  function lookback(title, rows, note = "") {
    const items = rows.filter(([, v]) => String(v ?? "").trim());
    if (!items.length) return "";
    return `<div class="lookback">
      <div class="lookback-title">🔗 ${title}</div>
      <ul>${items.map(([k, v]) => `<li><b>${esc(k)}</b>${esc(clip(v))}</li>`).join("")}</ul>
      ${note ? `<p class="lookback-note">${note}</p>` : ""}
    </div>`;
  }
  const lowAreas = () => AREAS.filter((a) => state.wheelNow[a] <= 4);
  const lowValue = () => state.values.slice().sort((a, b) => (state.valueScore[a] ?? 5) - (state.valueScore[b] ?? 5))[0];
  const wishCount = () => state.wishes.filter((w) => w.trim()).length;

  // ---------- screens ----------
  const screens = {
    intro() {
      return `
      <section class="card hero" aria-label="表紙">
        <span class="hero-spark s1" aria-hidden="true">✦</span>
        <span class="hero-spark s2" aria-hidden="true">✧</span>
        <span class="hero-spark s3" aria-hidden="true">✦</span>
        <span class="hero-spark s4" aria-hidden="true">✧</span>
        <span class="hero-spark s5" aria-hidden="true">✦</span>
        <div class="hero-inner">
          <div class="sparkles" aria-hidden="true">✨🌱✨</div>
          <div class="hero-eyebrow">ROADMAP WORKSHOP</div>
          <h1><span class="hero-year">2027<small>年</small></span><span class="hero-sub">自分らしく生きるための</span><span class="hero-title">ロードマップ</span></h1>
          <div class="hero-rule" aria-hidden="true"><i></i>✦<i></i></div>
        </div>
      </section>

      <section class="card">
        ${field("name", { label: `あなたのお名前（ニックネームでも） <span class="card-badge">🖼 カードに載ります</span>`, input: true, placeholder: "例：はなこ" })}
        <p class="hint">🔒 書いた内容はこの端末のブラウザにだけ保存されます。どこにも送信されません。</p>
        ${browserNote()}
        <p class="hint">⏰ 時間がなければ、全部書けなくても大丈夫。<span class="card-badge">🖼 カードに載ります</span> の印があるところだけは、書いてみてくださいね。</p>
        <div class="btn-row"><button class="btn primary" data-go="1" type="button">はじめる ✨</button></div>
      </section>`;
    },

    reflect() {
      return `
      <section class="card">
        <div class="eyebrow">STEP 1 <span class="time-badge">ワーク 10分</span> <span class="time-badge share-badge">💬 シェア 5分</span></div>
        <h2>これまでの自分を振り返る</h2>
        <p class="lead">2026年をゆっくり思い出してみましょう。小さなことでも、ぜんぶ大切な一年の一部です。ここで書いたことが、②の「大切にしたいこと」のヒントになります。</p>
      </section>

      <section class="card">
        <h3>📝 2026年を振り返って言葉にする <span class="time-badge">7分</span></h3>
        <p class="hint">🍀 全部うめなくて大丈夫。手帳やスマホの写真を見返すと思い出しやすいです。書いているうちに思いが広がってきたら、ほかの質問にもどうぞ。</p>
        <div class="grid-2">
          <div>${field("reflect.joy", { label: "😊 うれしかったこと・楽しかったこと", placeholder: "例：久しぶりに友だちと旅行できた" })}</div>
          <div>${field("reflect.effort", { label: "💪 がんばったこと・続けられたこと", placeholder: "例：毎朝のお弁当づくり" })}</div>
          <div>${field("reflect.hard", { label: "🌧 しんどかったこと・モヤモヤしたこと", hint: "書ける範囲で大丈夫です", placeholder: "例：忙しくて自分の時間がなかった" })}</div>
          <div>${field("reflect.learned", { label: "💡 気づいたこと・学んだこと", placeholder: "例：休むことも大事だとわかった" })}</div>
        </div>
        ${field("reflect.thanks", { label: "💐 2026年の自分に「ありがとう」を伝えるなら？", rows: 2, placeholder: "例：いろいろあったけど、よくやってたよ" })}
      </section>

      <section class="card">
        <h3>🎯 いまの私の「満足度」チェック <span class="time-badge">3分</span></h3>
        <p class="hint">ふりかえりを思い出しながら、それぞれの分野のいまの満足度を 0〜10 でつけてみましょう。正解はありません。点数の低い分野は、③で「2027年のありたい姿」を考えるときに出てきます。</p>
        <div class="wheel-wrap">
          <div id="radarBox">${radarSVG({ showFuture: false })}</div>
          <div>${sliders("wheelNow")}</div>
        </div>
      </section>`;
    },

    values() {
      const chosen = state.values;
      const chips = allValues().map((v) => {
        const on = chosen.includes(v);
        const dis = !on && chosen.length >= MAX_VALUES;
        return `<button type="button" class="value-chip${on ? " on" : ""}" data-value="${esc(v)}" aria-pressed="${on}" ${dis ? "disabled" : ""}>${esc(v)}</button>`;
      }).join("");
      const ranked = chosen.length
        ? `<ol class="rank-list">${chosen.map((v, i) => `
            <li class="rank-item">
              <span class="rank-num">${i + 1}</span>
              <div>
                <div class="name">${esc(v)}</div>
                <textarea data-why="${esc(v)}" rows="2" placeholder="なぜ大切？①のふりかえりの中で、どんな場面にあらわれていた？" aria-label="${esc(v)}が大切な理由">${esc(state.valueWhy[v] || "")}</textarea>
                <div class="slider-row score-row">
                  <span>いま大切に<br>できている度</span>
                  <input type="range" min="0" max="10" step="1" value="${state.valueScore[v] ?? 5}" data-score="${esc(v)}" aria-label="${esc(v)}をいま大切にできている度">
                  <output>${state.valueScore[v] ?? 5}</output>
                </div>
              </div>
              <div class="rank-btns">
                <button type="button" class="icon-btn" data-move="${i}" data-dir="-1" aria-label="上へ" ${i === 0 ? "disabled" : ""}>▲</button>
                <button type="button" class="icon-btn" data-move="${i}" data-dir="1" aria-label="下へ" ${i === chosen.length - 1 ? "disabled" : ""}>▼</button>
              </div>
            </li>`).join("")}</ol>`
        : `<p class="hint">上から言葉を選ぶと、ここに並びます。</p>`;
      const R = state.reflect;

      return `
      <section class="card">
        <div class="eyebrow">STEP 2 <span class="time-badge">ワーク 12分</span> <span class="time-badge share-badge">💬 シェア 6分</span></div>
        <h2>本当に大切にしたいことを見つめる</h2>
        <p class="lead">うれしかったこと、がんばれたことの奥には、あなたが大切にしている価値観がかくれています。①のふりかえりを手がかりに見つけていきましょう。</p>
      </section>

      <section class="card">
        <h3>💎 心が反応する言葉を選ぶ <span class="time-badge">3分</span> <span class="card-badge">🖼 カードに載ります</span></h3>
        ${lookback("①で書いたこと", [["😊 うれしかった", R.joy], ["💪 がんばった", R.effort], ["🌧 モヤモヤした", R.hard], ["💡 気づいた", R.learned]],
          "うれしかったことには「満たされた価値観」が、モヤモヤしたことには「満たされなかった価値観」がかくれています。")}
        <p class="lead">心が「これだ」と反応する言葉を、直感で <b>${MAX_VALUES}つ</b> まで選んでください。</p>
        <div class="value-head">
          <p class="hint">選んだ数：<span class="counter">${chosen.length}</span> / ${MAX_VALUES}<br>選んだ言葉をもう一度タップすると外せます。</p>
          ${chosen.length ? `<button type="button" class="btn ghost small-btn" id="valuesResetBtn">↺ 選び直す</button>` : ""}
        </div>
        <div class="confirm-box" id="valuesResetConfirm" hidden>
          <p>選んだ言葉をすべて外して、選び直しますか？<br><small>書いた理由や点数は残るので、同じ言葉を選び直せば元に戻ります。</small></p>
          <div class="btn-row">
            <button type="button" class="btn ghost" id="valuesResetCancel">やめておく</button>
            <button type="button" class="btn primary" id="valuesResetYes">選び直す</button>
          </div>
        </div>
        <div class="values" id="valueChips">${chips}</div>
        <div class="add-value">
          <input type="text" id="newValue" placeholder="ぴったりの言葉がなければ追加" maxlength="20">
          <button type="button" class="btn soft" id="addValueBtn">追加</button>
        </div>
      </section>

      <section class="card">
        <h3>🪜 大切な順に並べて、理由と「いまの自分」を見る <span class="time-badge">6分</span></h3>
        <p class="hint">▲▼ で順番を入れ替えられます。理由を書いたら、「いまの暮らしで、どのくらい大切にできているか」も 0〜10 でつけてみましょう。</p>
        <div id="rankBox">${ranked}</div>
        ${chosen.length ? field("valueGap", { label: "🔍 点数が低かった価値観を、もう少し大切にするには？", hint: "大切なのに満たせていない価値観に、2027年のヒントがかくれています。③で「やりたいこと」を考えるときに使います。", rows: 2, placeholder: "例：「余白」が3点。予定を詰めこまない日を月に2日つくりたい" }) : ""}
      </section>

      <section class="card">
        <h3>🌿 「あ、いま自分らしいな」と感じる瞬間 <span class="time-badge">3分</span></h3>
        <p class="hint">選んだ価値観が満たされているのは、どんなときでしょう？ この瞬間が、③で描く「理想の私」の手がかりになります。</p>
        ${field("valueMoment", { rows: 3, placeholder: "例：好きな音楽を聴きながら、ゆっくりコーヒーを飲んでいるとき" })}
      </section>`;
    },

    future() {
      const ws = state.wishes.filter((w) => w.trim());
      const low = lowAreas();
      // はじめて③を開いたとき、①で満足度が低かった分野を2つまで選んでおく
      if (!state.focusInit) {
        state.focusAreas = low.slice().sort((a, b) => state.wheelNow[a] - state.wheelNow[b]).slice(0, MAX_FOCUS);
        state.focusInit = true; save();
      }
      const focus = state.focusAreas;
      return `
      <section class="card">
        <div class="eyebrow">STEP 3 <span class="time-badge">ワーク 24分</span> <span class="time-badge share-badge">💬 シェア 6分</span></div>
        <h2>2027年のありたい自分を思い描く</h2>
        <p class="lead">②で見つけた「大切にしたいこと」をもとに、2027年を描いていきます。やりたいこと → ありたい姿 → 理想の私 → テーマ → 宣言 の順に、少しずつ形にしていきましょう。</p>
      </section>

      <section class="card">
        <h3>🌈 2027年にやりたいこと 10 <span class="time-badge">4分</span> <span class="card-badge">🖼 カードに載ります</span></h3>
        ${lookback("②で見つけたこと", [["💎 大切にしたいこと", state.values.join("・")], ["🔍 もう少し大切にしたい", state.valueGap], ["🌿 自分らしい瞬間", state.valueMoment]],
          "大切にしたいことが満たされることも、やりたいことに入れてみましょう。")}
        <p class="hint">10個を目安に、大きなことも小さなことも、思いつくまま書き出してみましょう。「ケーキを1ホール食べる」でも OK。数を出すほど、本音が見えてきます。</p>
        <p class="hint">いま <span class="counter" id="wishCount">${wishCount()}</span> / ${WISH_COUNT} 個</p>
        <ol class="wishes">
          ${state.wishes.map((w, i) => `<li><input type="text" id="f-wish-${i}" data-k="wishes.${i}" value="${esc(w)}" aria-label="やりたいこと ${i + 1}" placeholder="${i === 0 ? "例：ひとり旅に行く" : i === 1 ? "例：朝ヨガを習慣に" : ""}"></li>`).join("")}
        </ol>
      </section>

      <section class="card">
        <h3>🧭 分野ごとの「ありたい姿」と満足度 <span class="time-badge">5分</span></h3>
        <p class="hint"><b>① 2027年の満足度</b>（1分）：①でつけた「いまの満足度」を見ながら、2027年にどのくらい満たされていたいか、8つの分野に点数をつけましょう。満点じゃなくていいんです。${low.length ? `<br>🌱 印は、いまの満足度が低めだった分野です。` : ""}</p>
        <div class="wheel-wrap">
          <div id="radarBox">${radarSVG()}${legend()}</div>
          <div class="focus-sliders">${AREAS.map((a) => `
            <div class="slider-row">
              <span>${low.includes(a) ? "🌱" : ""}${esc(a)} <small>いま${state.wheelNow[a]}</small></span>
              <input type="range" min="0" max="10" step="1" value="${state.wheelFuture[a]}" data-wheel="wheelFuture" data-area="${esc(a)}" aria-label="${esc(a)}の2027年の満足度">
              <output>${state.wheelFuture[a]}</output>
            </div>`).join("")}
          </div>
        </div>
        <p class="hint" style="margin-top:16px"><b>② 特に気になる分野を2つ選んで、「ありたい姿」を書く</b>（4分）：「〜している」と、もう叶ったように書くのがコツです。</p>
        <p class="hint">選んだ数：<span class="counter">${focus.length}</span> / ${MAX_FOCUS}　選んだ分野をもう一度タップすると外せます。</p>
        <div class="values">${AREAS.map((a) => {
          const on = focus.includes(a), dis = !on && focus.length >= MAX_FOCUS;
          return `<button type="button" class="value-chip${on ? " on" : ""}" data-focus="${esc(a)}" aria-pressed="${on}" ${dis ? "disabled" : ""}>${low.includes(a) ? "🌱 " : ""}${esc(a)}</button>`;
        }).join("")}</div>
        ${focus.length ? `<div class="future-areas" style="margin-top:12px">
          ${focus.map((a) => `<div class="area-box">
            <label for="f-area-${AREAS.indexOf(a)}">🧭 ${esc(a)} <small style="font-weight:400;color:var(--muted)">いま ${state.wheelNow[a]}</small></label>
            <textarea id="f-area-${AREAS.indexOf(a)}" data-k="future.areas.${a}" rows="3" placeholder="例：〜している">${esc(state.future.areas[a])}</textarea>
          </div>`).join("")}
        </div>` : `<p class="hint">上から2つ選ぶと、ここに記入欄が出ます。</p>`}
      </section>

      <section class="card">
        <h3>☀️ 未来の私になりきる <span class="time-badge">10分</span> <span class="card-badge">🖼 カードに載ります</span></h3>
        ${lookback("②で見つけたこと", [["💎 大切にしたいこと", state.values.join("・")], ["🌿 自分らしい瞬間", state.valueMoment]],
          "大切にしたいことが満たされ、上で書いた「やりたいこと」が叶って「ありたい姿」になった2027年の自分を思い浮かべてみましょう。")}
        ${field("future.day", { label: "☀️ 2027年の「理想の私」", hint: "どんな表情で、どんな気持ちで過ごしていますか？ 誰と、どこで、何をしていますか？", rows: 4, placeholder: "例：毎朝ベランダで深呼吸して、好きな仕事に笑顔で向かっている私" })}
        <label class="q" for="f-future-letter">💌 2027年の私から、いまの私への手紙<small>「〜だったね」「大丈夫だよ」と、理想の私になりきって書いてみましょう。</small></label>
        <textarea id="f-future-letter" class="letter" data-k="future.letter" rows="6" placeholder="${esc((state.name || "わたし") + "へ")}">${esc(state.future.letter)}</textarea>
      </section>

      <section class="card">
        <h3>🎨 2027年の私のテーマ <span class="time-badge">2分</span> <span class="card-badge">🖼 カードに載ります</span></h3>
        <p class="hint">大切にしたいこと、やりたいこと、理想の私を眺めて、共通する気持ちをひとこと（漢字一文字でも）にしてみましょう。</p>
        ${field("future.theme", { input: true, cls: "theme-input", placeholder: "例：ゆるやかに、ひらく" })}
      </section>

      <section class="card">
        <h3>📣 2027年の宣言 <span class="time-badge">3分</span> <span class="card-badge">🖼 カードに載ります</span></h3>
        <p class="hint">ここまでの言葉（テーマ・大切にしたいこと・やりたいこと）をつなげて、1〜2文の宣言にしましょう。ボタンで下書きをつくってから、自分の言葉に直すのがおすすめです。</p>
        <div class="btn-row" style="justify-content:flex-start;margin-top:0"><button type="button" class="btn soft" id="draftBtn">✏️ 下書きをつくる</button></div>
        ${field("action.declaration", { rows: 3, placeholder: "例：私は2027年、「ゆるやかに、ひらく」をテーマに、安心と自由を大切にして過ごします。" })}
      </section>`;
    },

    roadmap() {
      const t = (s) => (s && s.trim() ? `<p>${esc(s.trim())}</p>` : `<p class="empty">（未記入）</p>`);
      const areas = AREAS.filter((a) => state.future.areas[a]?.trim());
      const vals = state.values;
      const R = state.reflect;
     return `
      <div class="save-callout no-print">
        <p>📸 <b>さいごに、カードを保存しましょう。</b><br>ここまでの答えを1枚の「2027年のロードマップ」カードにまとめました。保存しておくと、いつでも見返せます。</p>
        ${browserNote()}
        <button type="button" class="btn primary" id="toCardBtn">カードをつくる ↓</button>
      </div>

      <section class="roadmap" id="roadmap">
        <div class="rm-head">
          <div class="eyebrow">MY ROADMAP 2027</div>
          <div class="who">${esc(state.name ? state.name + " さん" : "わたし")} の 2027年のテーマ</div>
          <div class="rm-theme">${state.future.theme.trim() ? "「" + esc(state.future.theme.trim()) + "」" : "<span class='empty' style='font-size:16px;color:var(--muted)'>（テーマ未記入）</span>"}</div>
          ${state.action.declaration.trim() ? `<p class="rm-decl">${esc(state.action.declaration.trim())}</p>` : ""}
        </div>

        <div class="rm-grid">
          <div class="rm-box">
            <h3>① 2026年のわたし</h3>
            ${R.joy.trim() ? `<p>😊 ${esc(R.joy.trim())}</p>` : ""}
            ${R.effort.trim() ? `<p>💪 ${esc(R.effort.trim())}</p>` : ""}
            ${R.learned.trim() ? `<p>💡 ${esc(R.learned.trim())}</p>` : ""}
            ${R.thanks.trim() ? `<p>💐 ${esc(R.thanks.trim())}</p>` : ""}
            ${!(R.joy + R.effort + R.learned + R.thanks).trim() ? `<p class="empty">（未記入）</p>` : ""}
          </div>
          <div class="rm-box">
            <h3>② 大切にしたいこと</h3>
            ${vals.length ? `<div class="rm-values">${vals.map((v, i) => `<span class="${i > 2 ? "sub" : ""}">${i + 1}. ${esc(v)} <small>${state.valueScore[v] ?? 5}/10</small></span>`).join("")}</div>` : `<p class="empty">（未選択）</p>`}
            ${vals[0] && state.valueWhy[vals[0]]?.trim() ? `<p style="margin-top:8px">${esc(state.valueWhy[vals[0]].trim())}</p>` : ""}
            ${state.valueGap.trim() ? `<p style="margin-top:6px">🔍 ${esc(state.valueGap.trim())}</p>` : ""}
            ${state.valueMoment.trim() ? `<p style="margin-top:6px">🌿 ${esc(state.valueMoment.trim())}</p>` : ""}
          </div>

          ${wishCount() ? `<div class="rm-box wide">
            <h3>③ 2027年にやりたいこと（${wishCount()}個）</h3>
            <div class="rm-wishes">${state.wishes.filter((w) => w.trim()).map((w) => `<span>${esc(w.trim())}</span>`).join("")}</div>
          </div>` : ""}

          <div class="rm-box">
            <h3>③ 2027年のありたい姿</h3>
            ${areas.length ? `<ul>${areas.map((a) => `<li><b>${esc(a)}</b>：${esc(state.future.areas[a].trim())}</li>`).join("")}</ul>` : `<p class="empty">（未記入）</p>`}
          </div>
          <div class="rm-box">
            <h3>満足度　いま → 2027年</h3>
            ${radarSVG({ size: 280 })}${legend()}
          </div>

          <div class="rm-box wide">
            <h3>☀️ 2027年の理想の私</h3>
            ${t(state.future.day)}
          </div>

          ${state.future.letter.trim() ? `<div class="rm-box wide"><h3>💌 2027年の私からの手紙</h3><p class="rm-letter">${esc(state.future.letter.trim())}</p></div>` : ""}

        </div>
        <div class="rm-foot">2027年の私、ちょっと楽しみかも 😊</div>
      </section>

      <section class="card no-print" id="cardMaker">
        <h3>🖼 カードをつくる <span class="time-badge">6分</span></h3>
        <p class="hint">好きな背景を選んで、カード画像を保存してくださいね（A4サイズの画像になります）。</p>
        <div class="bg-picker" role="radiogroup" aria-label="背景を選ぶ">
          ${CARD_BGS.map((b, i) => `<button type="button" class="bg-opt${state.cardBg === i ? " on" : ""}" data-bg="${i}" role="radio" aria-checked="${state.cardBg === i}"><img alt="" data-thumb="${i}"><span>${esc(b.name)}</span></button>`).join("")}
        </div>
        <div class="phrase-maker">
          <h3>✨ あなたへ贈る 2027年のことば</h3>
          <p class="hint">あなたが選んだ「大切にしたいこと」やテーマ、満足度をもとに、カードのいちばん上に載せることばを選びました。好きな案を選んだり、自分で書き直したりできます。</p>
          <div id="phraseBox"></div>
          <div class="phrase-edit">
            <input type="text" id="f-cardPhrase" data-k="cardPhrase" maxlength="30" value="${esc(state.cardPhrase)}" aria-label="カードに載せることば" placeholder="ことばを自由に書き直せます">
            <button type="button" class="btn soft" id="phraseAgainBtn">🔄 別の案</button>
          </div>
        </div>
        <div class="card-preview"><img id="cardImg" alt="カードのプレビュー"></div>
        <div class="btn-row">
          <button type="button" class="btn primary" id="saveCardBtn">⬇ カード画像を保存</button>
        </div>
        <p class="hint" style="text-align:center">スマホは上の画像を長押し、パソコンは右クリックでも保存できます。</p>
      </section>

      <section class="card closing no-print">
        <div class="big">おつかれさまでした！🎉</div>
        <p class="lead">${EMBED
          ? "できあがったロードマップは、スクリーンショットで保存したり、テキストをコピーしてメモ帳に貼ったりして、ときどき見返してみてください。"
          : "できあがったロードマップは、印刷したり保存したりして、ときどき見返してみてください。"}</p>
        <div class="btn-row">
          ${EMBED ? "" : `<button type="button" class="btn primary" id="printBtn">🖨 印刷 / PDFで保存</button>`}
          <button type="button" class="btn ${EMBED ? "primary" : "soft"}" id="copyBtn">📋 テキストをコピー</button>
          ${EMBED ? "" : `<button type="button" class="btn soft" id="txtBtn">📄 テキストで保存</button>`}
        </div>
        <textarea id="copyFallback" rows="8" readonly hidden aria-label="コピー用テキスト" style="margin-top:12px"></textarea>
        <div class="btn-row">
          ${EMBED ? "" : `<button type="button" class="btn ghost" id="backupBtn">💾 バックアップを保存</button>
          <label class="btn ghost" style="display:inline-block">📂 バックアップを読み込む<input type="file" id="importFile" accept="application/json,.json" hidden></label>`}
          <button type="button" class="btn ghost" id="resetBtn">🗑 すべて消して最初から</button>
        </div>
        <div class="confirm-box" id="resetConfirm" hidden>
          <p>入力した内容をすべて消して、最初からやり直しますか？<br><small>この操作は取り消せません。</small></p>
          <div class="btn-row">
            <button type="button" class="btn ghost" id="resetCancel">やめておく</button>
            <button type="button" class="btn primary" id="resetYes">消して最初から</button>
          </div>
        </div>
      </section>`;
    },
  };

  // ---------- plain-text export ----------
  function toText() {
    const L = [];
    const add = (h, v) => { if (v && String(v).trim()) L.push(`■ ${h}`, String(v).trim(), ""); };
    L.push("━━━━━━━━━━━━━━━━━━━━", `  MY ROADMAP 2027${state.name ? " ／ " + state.name : ""}`, "━━━━━━━━━━━━━━━━━━━━", "");
    add("2027年のことば", currentPhrase());
    add("2027年のテーマ", state.future.theme);
    add("2027年の宣言", state.action.declaration);
    L.push("【① これまでの自分】", "");
    add("うれしかったこと", state.reflect.joy);
    add("がんばったこと", state.reflect.effort);
    add("しんどかったこと", state.reflect.hard);
    add("気づいたこと", state.reflect.learned);
    add("2026年の自分へ", state.reflect.thanks);
    L.push("【② 大切にしたいこと】", "");
    state.values.forEach((v, i) => L.push(`${i + 1}. ${v}（いま ${state.valueScore[v] ?? 5}/10）${state.valueWhy[v]?.trim() ? " … " + state.valueWhy[v].trim() : ""}`));
    if (state.values.length) L.push("");
    add("もう少し大切にするには", state.valueGap);
    add("自分らしいと感じる瞬間", state.valueMoment);
    L.push("【③ 2027年の私】", "");
    const ws = state.wishes.filter((w) => w.trim());
    if (ws.length) L.push(`■ やりたいこと（${ws.length}個）`, ...ws.map((w, i) => `  ${i + 1}. ${w.trim()}`), "");
    L.push("満足度（いま → 2027年）", ...AREAS.map((a) => `  ${a}：${state.wheelNow[a]} → ${state.wheelFuture[a]}`), "");
    AREAS.forEach((a) => add(a, state.future.areas[a]));
    add("理想の私", state.future.day);
    add("2027年の私からの手紙", state.future.letter);
   L.push("2027年の私、ちょっと楽しみかも 😊");
    return L.join("\n");
  }

  function fmtDate(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
    return m ? `${m[1]}年${Number(m[2])}月${Number(m[3])}日` : iso;
  }

  function draftDeclaration() {
    const theme = state.future.theme.trim();
    const vals = state.values.slice(0, 3);
    const wish = state.wishes.map((w) => w.trim()).find(Boolean);
    let s = "私は2027年、";
    if (theme) s += `「${theme}」をテーマに、`;
    s += vals.length ? `${vals.join("と")}を大切にして過ごします。` : "自分らしく過ごします。";
    if (wish) s += `まずは「${wish}」を叶えます。`;
    return s;
  }

  function download(filename, text, type) {
    const blob = new Blob([text], { type });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  // ---------- roadmap card (A4 image) ----------
  // 背景は ChatGPT で作った8枚（images フォルダの bg1〜bg8）。読み込めないときはやさしいグラデーションで代用。
  const CARD_W = 1240, CARD_H = 1754; // A4 @150dpi
  const CARD_BGS = [
    { name: "ローズの朝焼け", src: "images/bg1.webp", grad: ["#fbe3ea", "#f8d9c8"], accent: "#c2557a", panel: 0.5 },
    { name: "星降る夜明け", src: "images/bg2.webp", grad: ["#4b3f8f", "#f6d9b0"], accent: "#6b4fb0", panel: 0.64 },
    { name: "光の花の小道", src: "images/bg3.webp", grad: ["#dff3ea", "#fdf6dc"], accent: "#3f8f6c", panel: 0.5 },
    { name: "ラベンダーの夜明け", src: "images/bg4.webp", grad: ["#e6dcf6", "#fbe6d8"], accent: "#7e5bb5", panel: 0.5 },
    { name: "海とひかりのノート", src: "images/bg5.webp", grad: ["#fbeee6", "#f6e3c0"], accent: "#b07a26", panel: 0.46 },
    { name: "桜ひかる朝", src: "images/bg6.webp", grad: ["#fbe6ef", "#fdf3e6"], accent: "#c95a83", panel: 0.46 },
    { name: "青空と白い鳩", src: "images/bg7.webp", grad: ["#cfe4f8", "#fdeccf"], accent: "#3f78b0", panel: 0.42 },
    { name: "ひかりの扉", src: "images/bg8.webp", grad: ["#fbefe6", "#f7e6d0"], accent: "#b0802e", panel: 0.4 },
  ];
  // 背景画像は使うときに読み込む（全部を最初に読み込むとスマホが重くなるため）。失敗したら次のときにもう一度試す
  const bgCache = [];
  function loadBgOnce(src) {
    return new Promise((res) => {
      const img = new Image();
      const t = setTimeout(() => res(null), 15000);
      img.onload = () => { clearTimeout(t); (img.decode ? img.decode().catch(() => {}) : Promise.resolve()).then(() => res(img)); };
      img.onerror = () => { clearTimeout(t); res(null); };
      img.src = src;
    });
  }
  function bgImage(i) {
    if (!bgCache[i]) {
      bgCache[i] = (async () => (await loadBgOnce(CARD_BGS[i].src)) || (await loadBgOnce(CARD_BGS[i].src)))();
      bgCache[i].then((img) => { if (!img) bgCache[i] = null; });
    }
    return bgCache[i];
  }

  function drawFallbackBg(ctx, b, W, H) {
    const g = ctx.createLinearGradient(0, 0, W * 0.3, H);
    g.addColorStop(0, b.grad[0]); g.addColorStop(1, b.grad[1]);
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  }
  function sparkle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r);
    ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); ctx.fill();
  }
  function drawCover(ctx, img, W, H) {
    const s = Math.max(W / img.width, H / img.height);
    const w = img.width * s, h = img.height * s;
    ctx.drawImage(img, (W - w) / 2, (H - h) / 2, w, h);
  }
  async function drawBg(ctx, i, W, H) {
    const img = await bgImage(i);
    if (img) drawCover(ctx, img, W, H); else drawFallbackBg(ctx, CARD_BGS[i], W, H);
  }

  // 日本語向け：1文字ずつ幅をはかって折り返す
  function wrapText(ctx, text, maxW, maxLines) {
    const lines = [];
    for (const para of String(text).split("\n")) {
      let line = "";
      for (const ch of para) {
        if (ctx.measureText(line + ch).width > maxW && line) { lines.push(line); line = ch; }
        else line += ch;
      }
      lines.push(line);
    }
    if (lines.length > maxLines) {
      lines.length = maxLines;
      let last = lines[maxLines - 1];
      while (last && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
      lines[maxLines - 1] = last + "…";
    }
    return lines;
  }
  function roundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }

  const FONT = '"Zen Maru Gothic", "Hiragino Maru Gothic ProN", "Hiragino Sans", "Yu Gothic", sans-serif';
  async function renderCard() {
    try { await Promise.all([document.fonts.load(`700 40px "Zen Maru Gothic"`), document.fonts.load(`400 40px "Zen Maru Gothic"`)]); } catch (_) {}
    const W = CARD_W, H = CARD_H, b = CARD_BGS[state.cardBg] || CARD_BGS[0];
    const cv = document.createElement("canvas"); cv.width = W; cv.height = H;
    const ctx = cv.getContext("2d");
    await drawBg(ctx, state.cardBg, W, H);

    const PX = 104, PY = 132, PW = W - PX * 2, PH = H - PY * 2;
    const TEXT = "#45343c", MUTED = "#86737b", A = b.accent;
    const tint = (alpha) => { ctx.globalAlpha = alpha; };

    // すりガラス風のパネル：中央ほど白く、ふちは背景がほんのり透ける
    ctx.save();
    ctx.shadowColor = "rgba(90,50,70,.16)"; ctx.shadowBlur = 50; ctx.shadowOffsetY = 12;
    roundRect(ctx, PX, PY, PW, PH, 56);
    const pg = ctx.createRadialGradient(W / 2, H / 2, PW * 0.2, W / 2, H / 2, PH * 0.62);
    pg.addColorStop(0, `rgba(255,255,255,${b.panel + 0.1})`);
    pg.addColorStop(1, `rgba(255,255,255,${b.panel - 0.14})`);
    ctx.fillStyle = pg; ctx.fill();
    ctx.restore();
    // 内側の細い二重ライン
    ctx.strokeStyle = A;
    tint(0.45); ctx.lineWidth = 2.5; roundRect(ctx, PX + 22, PY + 22, PW - 44, PH - 44, 40); ctx.stroke();
    tint(0.22); ctx.lineWidth = 1.5; roundRect(ctx, PX + 32, PY + 32, PW - 64, PH - 64, 34); ctx.stroke();
    tint(1);
    // 四隅のきらめき
    for (const [x, y] of [[PX + 22, PY + 22], [PX + PW - 22, PY + 22], [PX + 22, PY + PH - 22], [PX + PW - 22, PY + PH - 22]]) {
      ctx.fillStyle = "#fff"; sparkle(ctx, x, y, 22); ctx.fillStyle = A; sparkle(ctx, x, y, 14);
    }

    ctx.shadowColor = "rgba(255,255,255,.95)"; ctx.shadowBlur = 14;

    const cx = W / 2, inner = PW - 170, left = PX + 85;
    const footerTop = PY + PH - 130;
    let y = PY + 118;
    const font = (w, px) => (ctx.font = `${w} ${px}px ${FONT}`);
    const center = (lines, px, lh, color, weight = 400) => {
      font(weight, px); ctx.fillStyle = color; ctx.textAlign = "center";
      for (const l of lines) { ctx.fillText(l, cx, y); y += lh; }
    };
    const room = (need) => y + need < footerTop;
    const rule = (x1, x2, yy) => { ctx.strokeStyle = A; tint(0.5); ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x1, yy); ctx.lineTo(x2, yy); ctx.stroke(); tint(1); };
    const heading = (label) => {
      font(700, 32); ctx.fillStyle = A; ctx.textAlign = "left";
      sparkle(ctx, left + 12, y - 11, 13);
      ctx.fillText(label, left + 36, y);
      const w = ctx.measureText(label).width;
      ctx.setLineDash([3, 9]); rule(left + 56 + w, left + inner, y - 10); ctx.setLineDash([]);
      y += 62;
    };
    const who = state.name.trim() ? state.name.trim() + " さん" : "";

    // 見出し：MY ROADMAP 2027 ― 両側に細いライン
    font(700, 30); ctx.fillStyle = A; ctx.textAlign = "center";
    ctx.letterSpacing = "10px"; ctx.fillText("MY ROADMAP 2027", cx + 5, y); ctx.letterSpacing = "0px";
    const hw = 210;
    rule(cx - hw - 150, cx - hw - 10, y - 10); rule(cx + hw + 10, cx + hw + 150, y - 10);
    y += 64;
    center([`${who || "あなた"}へ贈る 2027年のことば`], 32, 50, MUTED);
    // 見出しのことば：1行に収まるまで文字を小さくし、それでも長ければ2行に
    const headline = currentPhrase();
    // 1行で収まればそのまま。収まらなければ読点（、）や空白のところで2行に分ける
    let tSize = 92, hLines = [headline];
    const fits = (lines, px) => { font(700, px); return lines.every((l) => ctx.measureText(l).width <= inner); };
    while (tSize > 68 && !fits(hLines, tSize)) tSize -= 4;
    if (!fits(hLines, tSize)) {
      const m = /^(.+?[、，,　 ])(.+)$/.exec(headline);
      hLines = m ? [m[1].trim(), m[2].trim()] : [headline.slice(0, Math.ceil(headline.length / 2)), headline.slice(Math.ceil(headline.length / 2))];
      tSize = 78;
      while (tSize > 52 && !fits(hLines, tSize)) tSize -= 4;
      font(700, tSize); hLines = hLines.flatMap((l) => wrapText(ctx, l, inner, 2)).slice(0, 2);
    }
    y += tSize * 0.95;
    ctx.save(); ctx.shadowBlur = 22;
    center(hLines, tSize, tSize * 1.22, A, 700);
    ctx.restore();
    const themeText = state.future.theme.trim();
    if (themeText && themeText !== headline) { y += 2; center([`テーマ「${themeText}」`], 30, 52, MUTED, 500); y += 12; }
    y += 10;
    if (state.action.declaration.trim()) {
      font(400, 34);
      center(wrapText(ctx, state.action.declaration.trim(), inner - 40, 4), 34, 58, TEXT);
    }
    // 区切りのきらめき
    y += 14; ctx.fillStyle = A; sparkle(ctx, cx, y, 16); sparkle(ctx, cx - 56, y, 8); sparkle(ctx, cx + 56, y, 8);
    rule(cx - 300, cx - 84, y); rule(cx + 84, cx + 300, y); y += 60;

    // 大切にしたいこと（白地＋色の縁どりのチップ）
    if (state.values.length && room(140)) {
      heading("大切にしたいこと");
      font(700, 32);
      let x = left;
      for (const v of state.values.slice(0, 5)) {
        const w = ctx.measureText(v).width + 60;
        if (x + w > left + inner) { x = left; y += 78; }
        roundRect(ctx, x, y - 45, w, 64, 32); ctx.fillStyle = "rgba(255,255,255,.72)"; ctx.fill();
        ctx.strokeStyle = A; ctx.lineWidth = 2.5; ctx.stroke();
        ctx.fillStyle = TEXT; ctx.textAlign = "left"; ctx.fillText(v, x + 30, y);
        x += w + 16;
      }
      y += 76;
    }

    const goalRoom = 0;

    // 2027年の理想の私
    const ideal = state.future.day.trim();
    if (ideal && y + 62 + 50 < footerTop - goalRoom) {
      heading("2027年の理想の私");
      font(400, 31); ctx.fillStyle = TEXT; ctx.textAlign = "left";
      const n = Math.max(1, Math.min(3, Math.floor((footerTop - goalRoom - y) / 50)));
      for (const l of wrapText(ctx, ideal.replace(/\n/g, " "), inner, n)) { ctx.fillText(l, left, y); y += 50; }
      y += 12;
    }

    // やりたいこと
    const wishes = state.wishes.filter((w) => w.trim()).map((w) => w.trim());
    if (wishes.length && y + 62 + 50 < footerTop - goalRoom) {
      heading(`2027年にやりたいこと（${wishes.length}個）`);
      font(400, 30); ctx.fillStyle = TEXT; ctx.textAlign = "left";
      const maxLines = Math.max(1, Math.min(4, Math.floor((footerTop - goalRoom - y) / 50)));
      for (const l of wrapText(ctx, wishes.map((w) => "♡ " + w).join("　"), inner, maxLines)) { ctx.fillText(l, left, y); y += 50; }
      y += 12;
    }

    // フッター
    y = footerTop + 78;
    font(700, 38); ctx.fillStyle = A; ctx.textAlign = "center";
    const closing = "2027年の私、ちょっと楽しみかも";
    ctx.fillText(closing, cx, y);
    const cw = ctx.measureText(closing).width / 2;
    sparkle(ctx, cx - cw - 34, y - 13, 12); sparkle(ctx, cx + cw + 34, y - 13, 12);
    return cv;
  }

  let cardBlob = null, cardUrl = null, cardJob = 0;
  async function refreshCard() {
    const img = $("#cardImg");
    if (!img) return;
    const job = ++cardJob;
    const cv = await renderCard();
    if (job !== cardJob) return;
    cardBlob = await new Promise((r) => cv.toBlob(r, "image/jpeg", 0.92));
    if (job !== cardJob || !cardBlob) return;
    if (cardUrl) URL.revokeObjectURL(cardUrl);
    cardUrl = URL.createObjectURL(cardBlob);
    const cur = $("#cardImg"); if (cur) cur.src = cardUrl;
  }
  async function paintThumbs() {
    for (const el of $$("[data-thumb]")) {
      const i = Number(el.dataset.thumb);
      // サムネイルはブラウザにそのまま任せる（読み込めなかったときだけ、やさしい色で代用）
      el.onerror = () => {
        el.onerror = null;
        const cv = document.createElement("canvas"); cv.width = 124; cv.height = 175;
        drawFallbackBg(cv.getContext("2d"), CARD_BGS[i], cv.width, cv.height);
        el.src = cv.toDataURL("image/jpeg", 0.85);
      };
      el.decoding = "async";
      el.src = CARD_BGS[i].src;
    }
  }
  // ---------- 2027年のことば（カードの見出し） ----------
  // あらかじめ用意したことばの中から、その人の「大切にしたいこと」「テーマ」
  // 「満足度がいちばん伸びる分野」に合うものを選ぶ。AI は使わない。
  const VALUE_PHRASES = {
    "自由": ["自由な風にのって、咲く", "翼をひろげて、わたしの空へ", "軽やかに、自由に、輝く年"],
    "安心": ["安心をまとって、花ひらく", "やすらぎの中で、光を育てる", "ほっとできる場所から、未来へ"],
    "健康": ["すこやかな毎日が、光になる", "からだが喜ぶほうへ、歩く年", "元気な私が、未来をひらく"],
    "家族": ["大切な人と、笑顔を重ねる年", "ぬくもりの輪の中で、咲く", "家族の笑顔が、わたしの光"],
    "愛情": ["愛をめぐらせて、輝く一年", "あふれる愛が、未来を照らす", "やさしい愛に、包まれて咲く"],
    "友情": ["大切な仲間と、未来を描く", "つながる笑顔が、光になる", "友とわかちあう、きらめきの年"],
    "成長": ["一歩ずつ、新しい私へ", "伸びやかに、まだ見ぬ私へ", "昨日より少し、輝く私"],
    "挑戦": ["勇気の一歩が、未来をひらく", "はじめての扉を、軽やかに", "挑む私が、いちばん輝く"],
    "誠実": ["まっすぐな心が、光になる", "誠実に、美しく、わたしらしく", "まっすぐ歩く私が、未来をつくる"],
    "感謝": ["ありがとうが、未来を照らす", "感謝の花が、咲きほこる年", "ありがとうを重ねて、輝く"],
    "優しさ": ["やさしさが、未来を照らす", "やわらかな心で、花ひらく", "やさしさの光を、まとう年"],
    "楽しさ": ["わくわくが、未来を連れてくる", "楽しむ私が、いちばん輝く", "笑顔があふれる、きらめきの年"],
    "ユーモア": ["笑いの花が、咲く一年", "くすっと笑って、軽やかに進む", "笑顔の魔法で、未来をひらく"],
    "創造性": ["わたしの色で、未来を描く", "ひらめきが、光になる年", "つくる喜びが、花ひらく"],
    "美しさ": ["美しく、しなやかに、輝く", "美しいものに、囲まれて咲く", "心まで美しく、光る年"],
    "自然": ["風と光に、深呼吸", "自然のリズムで、花ひらく", "木もれ日の中で、わたしに還る"],
    "冒険": ["まだ見ぬ景色へ、出かけよう", "わくわくの地図を、ひろげて", "冒険の先に、新しい私"],
    "学び": ["学ぶ喜びが、未来をひらく", "知るたびに、世界が輝く", "学びの種が、花ひらく年"],
    "貢献": ["誰かの笑顔が、わたしの光", "わたしの手が、誰かを照らす", "ありがとうを、届ける一年"],
    "思いやり": ["思いやりの光を、まとって", "心をよせて、やさしく咲く", "思いやりが、未来をあたためる"],
    "自立": ["わたしの足で、軽やかに", "自分で選んで、凛と咲く", "しなやかに、わたしの道を"],
    "調和": ["やさしい調和の中で、咲く", "ちょうどいいバランスで、輝く", "心と暮らしが、ととのう年"],
    "落ち着き": ["静かな心で、光をみつける", "深呼吸して、ゆったり咲く", "おだやかな私が、未来をひらく"],
    "余白": ["余白に、光が満ちる年", "ゆとりの中で、花ひらく", "余白がくれる、しあわせ時間"],
    "好奇心": ["好奇心のままに、きらめく", "知りたい気持ちが、扉をひらく", "ときめきを、追いかける年"],
    "丁寧さ": ["ひとつひとつを、ていねいに", "ていねいな毎日が、光になる", "心をこめて、美しく咲く"],
    "情熱": ["胸の炎を、輝きに変えて", "情熱が、未来を照らす", "好きの気持ちが、わたしを動かす"],
    "信頼": ["信じる心が、未来をひらく", "わたしを信じて、咲く一年", "信頼のきずなに、包まれて"],
    "ありのまま": ["ありのままの私で、咲く", "そのままの私が、いちばん美しい", "飾らない私が、輝く年"],
    "つながり": ["つながる縁が、光になる", "手をつなぐように、未来へ", "出会いが、花ひらく年"],
    "豊かさ": ["心も暮らしも、豊かに咲く", "満ちていく、しあわせの年", "豊かな時間を、わたしに"],
    "遊び心": ["遊び心で、未来をいろどる", "くすっと楽しく、軽やかに", "わくわくを、ちりばめて"],
    "勇気": ["小さな勇気が、未来をひらく", "勇気の一歩が、光になる", "一歩ふみ出す私が、美しい"],
    "達成": ["叶える喜びを、かさねる年", "夢のつぼみが、花ひらく", "やりとげる私に、拍手を"],
    "表現": ["わたしの言葉で、輝く", "表現する私が、花ひらく", "心のままに、わたしを描く"],
    "ていねいな暮らし": ["ていねいな暮らしに、光がさす", "季節を味わい、ゆったり咲く", "日々を慈しむ、やさしい年"],
  };
  // 自分で追加した言葉のための型
  const CUSTOM_VALUE_PHRASES = [(v) => `${v}を胸に、光のほうへ`, (v) => `${v}が、未来を照らす`, (v) => `${v}とともに、花ひらく`];
  // 上位2つの価値観を組み合わせる型
  const COMBO_PHRASES = [
    (a, b) => `${a}と${b}が、未来を照らす`,
    (a, b) => `${a}を胸に、${b}へ羽ばたく`,
    (a, b) => `${a}も${b}も、わたしの宝物`,
    (a, b) => `${a}に包まれて、${b}を咲かせる`,
    (a, b) => `${a}と${b}を、両手いっぱいに`,
    (a, b) => `${a}を土台に、${b}を花ひらかせて`,
  ];
  // 2027年にいちばん満たしたい分野（満足度の伸び）から
  const AREA_PHRASES = {
    "仕事・活動": ["わたしらしい仕事で、輝く", "好きを力に、羽ばたく年", "活躍の舞台が、ひろがる"],
    "お金": ["豊かさが、めぐってくる年", "安心と豊かさを、育てる", "お金とも、仲よく笑顔で"],
    "からだ・健康": ["すこやかなからだで、軽やかに", "からだを慈しむ、やさしい年", "元気いっぱい、輝く私"],
    "こころ": ["心がほどけて、花ひらく", "心の声に、やさしく耳を", "晴れやかな心で、未来へ"],
    "家族・パートナー": ["大切な人と、ぬくもりを育てる", "笑顔のわが家に、光がさす", "寄りそう愛が、深まる年"],
    "友人・つながり": ["すてきな縁が、ひろがる年", "心かよう仲間と、輝く", "出会いが、未来をひらく"],
    "学び・成長": ["学ぶほどに、私が輝く", "新しい私に、出会う年", "伸びやかに、ひらいていく"],
    "遊び・趣味": ["好きなことで、満たされる年", "夢中になれる時間を、わたしに", "遊ぶように、軽やかに生きる"],
  };
  const GENERIC_PHRASES = [
    "2027年、わたしの花がひらく", "小さな一歩が、きらめく未来へ", "わたしらしく、光のほうへ", "未来の私が、ほほえんでいる",
    "今日の私が、未来をつくる", "きらめく明日へ、軽やかに", "わたしの物語が、輝きだす", "やさしく、強く、美しく",
  ];

  // 入力内容から決まる乱数（同じ答えなら同じ並び）
  function seeded(str) {
    let h = 2166136261;
    for (const ch of str) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
    return () => ((h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909)) >>> 0) / 4294967296;
  }
  function shuffled(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  function phraseSource() {
    return JSON.stringify([state.values.slice(0, 3), state.future.theme.trim(), growthArea()]);
  }
  function growthArea() {
    let best = null, gap = 0;
    for (const a of AREAS) { const d = state.wheelFuture[a] - state.wheelNow[a]; if (d > gap) { gap = d; best = a; } }
    return best;
  }

  // 候補を「いちばん大切な価値観 → 組み合わせ → 伸ばしたい分野 → テーマ → 2・3番目の価値観 → 共通」の順で交互に並べる
  function buildPhrasePool() {
    const rnd = seeded(phraseSource());
    const [v1, v2, v3] = state.values;
    const forValue = (v) => (VALUE_PHRASES[v] || CUSTOM_VALUE_PHRASES.map((f) => f(v)));
    const groups = [];
    if (v1) groups.push(shuffled(forValue(v1), rnd).map((phrase) => ({ phrase, why: `いちばん大切な「${v1}」から` })));
    if (v1 && v2) groups.push(shuffled(COMBO_PHRASES, rnd).map((f) => ({ phrase: f(v1, v2), why: `「${v1}」と「${v2}」を大切にするあなたへ` })));
    const area = growthArea();
    if (area) groups.push(shuffled(AREA_PHRASES[area], rnd).map((phrase) => ({ phrase, why: `2027年は「${area}」をもっと満たしたいあなたへ` })));
    const theme = state.future.theme.trim();
    if (theme) {
      const t = [theme.includes("、") ? `わたしらしく ${theme}` : `わたしらしく、${theme}`];
      if (!theme.includes("、")) t.push(`${theme}、輝く一年へ`);
      groups.push(t.map((phrase) => ({ phrase, why: "あなたが決めたテーマから" })));
    }
    for (const v of [v2, v3]) if (v) groups.push(shuffled(forValue(v), rnd).map((phrase) => ({ phrase, why: `大切にしたい「${v}」から` })));
    groups.push(shuffled(GENERIC_PHRASES, rnd).map((phrase) => ({ phrase, why: "2027年のあなたへ" })));
    const pool = [], seen = new Set();
    for (let i = 0; groups.some((g) => i < g.length); i++) {
      for (const g of groups) if (g[i] && !seen.has(g[i].phrase)) { seen.add(g[i].phrase); pool.push(g[i]); }
    }
    return pool;
  }

  const currentPhrase = () => state.cardPhrase.trim() || state.phraseIdeas[0]?.phrase || state.future.theme.trim() || "わたしらしく、輝く一年";

  // 3案ずつ見せる。again=true で次の3案へ
  function makePhrases({ again = false } = {}) {
    const pool = buildPhrasePool();
    const wasIdea = !state.cardPhrase.trim() || state.phraseIdeas.some((o) => o.phrase === state.cardPhrase.trim());
    const key = phraseSource();
    let offset = again && state.phraseKey === key ? (state.phraseOffset || 0) + 3 : 0;
    if (offset >= pool.length) offset = 0;
    state.phraseOffset = offset;
    state.phraseIdeas = [0, 1, 2].map((k) => pool[(offset + k) % pool.length]);
    state.phraseKey = key;
    // 自分で書き直したことばは残す。候補から選んでいたなら新しい1案目にする
    if (again || wasIdea) state.cardPhrase = state.phraseIdeas[0].phrase;
    save(); paintPhrases(); refreshCard();
  }

  function paintPhrases() {
    const box = $("#phraseBox");
    if (!box) return;
    const cur = currentPhrase();
    box.innerHTML = `
      <div class="phrase-list" role="radiogroup" aria-label="ことばの候補">
        ${state.phraseIdeas.map((o, i) => `<button type="button" class="phrase-opt${o.phrase === cur ? " on" : ""}" data-phrase="${i}" role="radio" aria-checked="${o.phrase === cur}"><b>${esc(o.phrase)}</b>${o.why ? `<small>${esc(o.why)}</small>` : ""}</button>`).join("")}
      </div>`;
    const input = $("#f-cardPhrase");
    if (input && document.activeElement !== input) input.value = state.cardPhrase;
  }

  // 共有リンク版はページから直接ダウンロードできないため、downloads 機能を使う
  const downloadsReady = EMBED && window.claude?.use ? window.claude.use("downloads").catch(() => null) : Promise.resolve(null);
  async function saveCard() {
    if (!cardBlob) await refreshCard();
    if (!cardBlob) return toast("画像をつくれませんでした");
    const filename = `roadmap2027${state.name.trim() ? "_" + state.name.trim() : ""}.jpg`;
    if (!EMBED) { download(filename, cardBlob, "image/jpeg"); return; }
    // ダウンロードできる人にはそのまま保存。一般公開のリンクなどでできないときは、保存用の大きな画像を出す
    const dl = await Promise.race([downloadsReady, new Promise((r) => setTimeout(() => r(null), 1500))]);
    if (!dl) return openSaveView();
    try { await dl.save({ filename, data: cardBlob }); toast("保存しました"); }
    catch (e) {
      if (e?.code === "declined") return;
      if (e?.code === "rate_limited") return toast("少し待ってからもう一度お試しください");
      openSaveView();
    }
  }

  // 保存用の画面：カードを大きく表示し、長押し（スマホ）／右クリック（パソコン）で保存してもらう
  let saveViewReturnFocus = null;
  async function openSaveView() {
    const dataUrl = await new Promise((res) => { const fr = new FileReader(); fr.onload = () => res(fr.result); fr.onerror = () => res(cardUrl); fr.readAsDataURL(cardBlob); });
    closeSaveView();
    saveViewReturnFocus = document.activeElement;
    const el = document.createElement("div");
    el.className = "save-view"; el.id = "saveView";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "saveViewTitle");
    const shotBtn = `<button type="button" class="btn ${IN_APP ? "primary" : "soft"}" id="shotModeBtn">📸 スクリーンショット用に大きく表示</button>`;
    el.innerHTML = IN_APP ? `
      <div class="save-view-inner">
        <p class="save-view-title" id="saveViewTitle">スクリーンショットで保存しましょう</p>
        <div class="save-view-howto">
          Messenger や LINE の中では、長押しで保存できないことがあります。<br>
          下のボタンを押すと、カードだけが画面いっぱいに表示されます。そのまま<b>スクリーンショット</b>を撮ってください。<br>
          <small>（Android：電源ボタン＋音量を下げるボタン／iPhone：サイドボタン＋音量を上げるボタン）</small>
        </div>
        ${shotBtn}
        <img src="${dataUrl}" alt="あなたのロードマップカード">
        <p class="hint" style="margin:0">長押しで保存できる場合は、上の画像を長押ししてもかまいません。</p>
        <button type="button" class="btn ghost" id="saveViewClose">とじる</button>
      </div>` : `
      <div class="save-view-inner">
        <p class="save-view-title" id="saveViewTitle">カード画像を保存しましょう</p>
        <ul class="save-view-howto">
          <li><b>スマホ</b>：下の画像を<b>長押し</b>して「写真に保存」（または「画像をダウンロード」）</li>
          <li><b>パソコン</b>：下の画像を<b>右クリック</b>して「名前を付けて画像を保存」</li>
          <li>長押しで保存できないときは、下の「📸」ボタンで大きく表示して<b>スクリーンショット</b>を撮ってください。</li>
        </ul>
        <img src="${dataUrl}" alt="あなたのロードマップカード">
        ${shotBtn}
        <button type="button" class="btn primary" id="saveViewClose">とじる</button>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add("no-scroll");
    $("#saveViewClose").focus();
  }
  // スクリーンショット用：カードだけを画面いっぱいに表示する。タップで元に戻る
  function openShotMode() {
    const src = $("#saveView img")?.src || cardUrl;
    if (!src) return;
    const el = document.createElement("div");
    el.className = "shot-mode"; el.id = "shotMode";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-label", "スクリーンショット用のカード表示");
    el.tabIndex = -1;
    el.innerHTML = `<img src="${src}" alt="あなたのロードマップカード"><p class="shot-hint">いまスクリーンショットを撮ってください<br><small>画面をタップすると戻ります</small></p>`;
    document.body.appendChild(el);
    el.focus();
    // 画面の上下のバーも隠せる端末では、全画面にする（できなくてもそのまま使える）
    try { const r = el.requestFullscreen?.({ navigationUI: "hide" }); r?.catch?.(() => {}); } catch (_) {}
    setTimeout(() => el.classList.add("hint-gone"), 2500);
  }
  function closeShotMode() {
    const el = $("#shotMode");
    if (!el) return;
    try { if (document.fullscreenElement) document.exitFullscreen?.().catch?.(() => {}); } catch (_) {}
    el.remove();
    $("#shotModeBtn")?.focus();
  }

  function closeSaveView() {
    const el = $("#saveView");
    if (!el) return;
    el.remove();
    document.body.classList.remove("no-scroll");
    if (saveViewReturnFocus?.focus) saveViewReturnFocus.focus();
    saveViewReturnFocus = null;
  }

  // ---------- render ----------
  const app = $("#app");

  function renderStepper() {
    $("#stepper").innerHTML = STEPS.map((s, i) => {
      const cls = i === state.step ? "active" : state.visited.includes(i) ? "done" : "";
      return `<button type="button" class="step-chip ${cls}" data-go="${i}" ${i === state.step ? 'aria-current="step"' : ""}>${s.label}</button>`;
    }).join("");
    const active = $(".step-chip.active");
    if (active) active.scrollIntoView({ block: "nearest", inline: "center" });
  }

  // LINE・Instagram・Facebook などアプリの中のブラウザで開かれたときだけ、案内を出す
  // （アプリ内ブラウザは閉じると保存した内容が消えることがあるため）
  const IN_APP = /\bLine\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger|KAKAOTALK|Twitter/i.test(navigator.userAgent || "");
  let inAppDismissed = false;

  // いま開いているブラウザと端末の名前（あとで同じブラウザで開いてもらうための案内）
  function browserInfo() {
    const ua = navigator.userAgent || "";
    let name = "";
    if (/Edg(e|A|iOS)?\//.test(ua)) name = "Edge";
    else if (/OPR\/|Opera/.test(ua)) name = "Opera";
    else if (/SamsungBrowser/.test(ua)) name = "Samsung Internet";
    else if (/Firefox\/|FxiOS/.test(ua)) name = "Firefox";
    else if (/Chrome\/|CriOS/.test(ua)) name = "Chrome";
    else if (/Safari\//.test(ua)) name = "Safari";
    const ipad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
    const device = ipad || /Tablet/.test(ua) ? "タブレット" : /iPhone|Android.*Mobile|Mobile/.test(ua) ? "スマホ" : /Android/.test(ua) ? "タブレット" : "パソコン";
    return { name, device };
  }
  function browserNote() {
    if (IN_APP) return "";
    const { name, device } = browserInfo();
    const where = name ? `この${device}の<b> ${name} </b>` : `この${device}の、いま使っているブラウザ`;
    return `<p class="hint browser-note">🌐 いまは ${name ? `<b>${name}</b>（${device}）` : `この${device}のブラウザ`}で開いています。書いた内容はこのブラウザにだけ保存されるので、あとで見返すときも、${where}で開いてください。</p>`;
  }
  function inAppNotice() {
    if (!IN_APP || inAppDismissed || state.step !== 0) return "";
    return `
      <div class="notice no-print" role="note" id="inAppNotice">
        <span class="notice-icon" aria-hidden="true">⚠️</span>
        <p><b>Messenger や LINE の中で開いています。</b><br>このままだと、書いた内容が消えたり、カード画像を保存しにくかったりします。<b>書き始める前に</b>、画面の右上や右下にある「︙」「…」などのメニューから<b>「ブラウザで開く」</b>（「Chromeで開く」「Safariで開く」）を選んでください。<br><small>※ 書き始めてから切り替えると、書いた内容は引き継がれません。</small></p>
        <button type="button" class="notice-close" id="inAppClose" aria-label="この案内を閉じる">×</button>
      </div>`;
  }

  // ①②③のワークのあとのシェアタイム。進行役の合図まで次のワークへ進まないように知らせる
  const SHARE = {
    reflect: ["2026年でいちばんうれしかったこと", "満足度をつけてみて、気づいたこと"],
    values: ["選んだ言葉と、それを選んだ理由", "「あ、いま自分らしいな」と感じる瞬間"],
    future: ["あなたの2027年のテーマと宣言", "やりたいことの中で、いちばんワクワクするもの"],
  };
  const SHARE_MIN = { reflect: 5, values: 6, future: 6 };
  function shareCard(key) {
    return `
      <section class="card share-stop" aria-labelledby="shareStopTitle">
        <div class="share-stop-sign" aria-hidden="true">✋</div>
        <h3 id="shareStopTitle">ここでいったんストップ！</h3>
        <p class="share-stop-lead">書けたら、<b>次のワークには進まずに</b>お待ちください。<br>このあと、みんなで <b>気づきをシェア</b> する時間です（${SHARE_MIN[key]}分）。</p>
        <div class="share-topics">
          <p class="share-topics-title">💬 シェアのテーマ（どれか1つでOK）</p>
          <ul>${SHARE[key].map((q) => `<li>${esc(q)}</li>`).join("")}</ul>
          <p class="hint" style="margin:6px 0 0">話せる範囲で大丈夫。聞くだけでも OK です。</p>
        </div>
        <p class="share-stop-foot">進行役の合図があってから、「つぎへ →」を押してください。</p>
      </section>`;
  }
  function openShareGate() {
    closeShareGate();
    const el = document.createElement("div");
    el.className = "save-view"; el.id = "shareGate";
    el.setAttribute("role", "dialog"); el.setAttribute("aria-modal", "true"); el.setAttribute("aria-labelledby", "shareGateTitle");
    el.innerHTML = `
      <div class="save-view-inner share-gate">
        <div class="share-stop-sign" aria-hidden="true">✋</div>
        <p class="save-view-title" id="shareGateTitle">いまは、シェアの時間です</p>
        <p style="margin:0;text-align:center">進行役の合図があるまで、次のワークには進まずにお待ちください。</p>
        <button type="button" class="btn primary" id="shareGateWait">待つ</button>
        <button type="button" class="btn ghost" id="shareGateGo">合図があったので次へ進む →</button>
      </div>`;
    document.body.appendChild(el);
    document.body.classList.add("no-scroll");
    $("#shareGateWait").focus();
  }
  function closeShareGate() {
    const el = $("#shareGate");
    if (!el) return;
    el.remove();
    document.body.classList.remove("no-scroll");
    $("#nextBtn")?.focus();
  }
  function next() {
    const key = STEPS[state.step].key;
    if (SHARE[key] && !state.sharePassed.includes(state.step)) return openShareGate();
    go(state.step + 1);
  }

  function render({ scroll = true } = {}) {
    const s = STEPS[state.step];
    app.innerHTML = `${inAppNotice()}<div class="screen" data-screen="${s.key}">${screens[s.key]()}${SHARE[s.key] ? shareCard(s.key) : ""}</div>`;
    renderStepper();
    $("#prevBtn").style.visibility = state.step === 0 ? "hidden" : "visible";
    const next = $("#nextBtn");
    next.style.visibility = state.step === STEPS.length - 1 ? "hidden" : "visible";
    next.textContent = state.step === STEPS.length - 2 ? "ロードマップを見る ✨" : "つぎへ →";
    if (scroll) window.scrollTo({ top: 0, behavior: "smooth" });
    if (s.key === "roadmap") {
      paintThumbs(); paintPhrases(); refreshCard();
      // 書いた内容が変わっていたら（または初めてなら）ことばを考える
      if (!state.phraseIdeas.length || state.phraseKey !== phraseSource()) makePhrases();
    }
  }

  function go(i) {
    i = Math.max(0, Math.min(STEPS.length - 1, i));
    state.step = i;
    if (!state.visited.includes(i)) state.visited.push(i);
    save();
    render();
  }

  function refreshRadar() {
    const box = $("#radarBox");
    if (!box) return;
    const future = STEPS[state.step].key !== "reflect";
    box.innerHTML = radarSVG({ showFuture: future }) + (future ? legend() : "");
  }

  // ---------- events ----------
  let phraseTypeTimer = null;
  document.addEventListener("input", (e) => {
    const el = e.target;
    if (el.dataset.k) {
      setPath(el.dataset.k, el.value); save();
      if (el.dataset.k.startsWith("wishes.")) { const c = $("#wishCount"); if (c) c.textContent = wishCount(); }
      if (el.dataset.k === "cardPhrase") {
        clearTimeout(phraseTypeTimer);
        phraseTypeTimer = setTimeout(() => { $$(".phrase-opt").forEach((b, i) => b.classList.toggle("on", state.phraseIdeas[i]?.phrase === state.cardPhrase.trim())); refreshCard(); }, 400);
      }
    }
    else if (el.dataset.score) {
      state.valueScore[el.dataset.score] = Number(el.value);
      el.nextElementSibling.textContent = el.value; save();
    }
    else if (el.dataset.why) { state.valueWhy[el.dataset.why] = el.value; save(); }
    else if (el.dataset.wheel) {
      state[el.dataset.wheel][el.dataset.area] = Number(el.value);
      el.nextElementSibling.textContent = el.value;
      refreshRadar(); save();
    }
  });

  document.addEventListener("click", (e) => {
    if (e.target.closest?.("#shotMode")) return closeShotMode();
    if (e.target.id === "saveView") return closeSaveView();
    if (e.target.id === "shareGate") return closeShareGate();
    const t = e.target.closest("button, [data-go]");
    if (!t) return;

    if (t.dataset.go !== undefined) return go(Number(t.dataset.go));

    if (t.dataset.value !== undefined) {
      const v = t.dataset.value;
      const idx = state.values.indexOf(v);
      if (idx >= 0) state.values.splice(idx, 1);
      else if (state.values.length < MAX_VALUES) state.values.push(v);
      save(); render({ scroll: false });
      return;
    }
    if (t.dataset.move !== undefined) {
      const i = Number(t.dataset.move), j = i + Number(t.dataset.dir);
      const arr = state.values;
      if (j < 0 || j >= arr.length) return;
      [arr[i], arr[j]] = [arr[j], arr[i]];
      save(); render({ scroll: false });
      return;
    }
    if (t.dataset.phrase !== undefined) {
      const o = state.phraseIdeas[Number(t.dataset.phrase)];
      if (o) { state.cardPhrase = o.phrase; save(); paintPhrases(); refreshCard(); }
      return;
    }
    if (t.dataset.focus !== undefined) {
      const a = t.dataset.focus, i = state.focusAreas.indexOf(a);
      if (i >= 0) state.focusAreas.splice(i, 1);
      else if (state.focusAreas.length < MAX_FOCUS) state.focusAreas.push(a);
      save(); render({ scroll: false });
      return;
    }
    if (t.dataset.bg !== undefined) {
      state.cardBg = Number(t.dataset.bg);
      $$(".bg-opt").forEach((el, i) => { el.classList.toggle("on", i === state.cardBg); el.setAttribute("aria-checked", i === state.cardBg); });
      save(); refreshCard();
      return;
    }

    switch (t.id) {
      case "prevBtn": return go(state.step - 1);
      case "nextBtn": return next();
      case "shareGateWait": return closeShareGate();
      case "shareGateGo":
        if (!state.sharePassed.includes(state.step)) state.sharePassed.push(state.step);
        closeShareGate(); go(state.step + 1);
        return;
      case "addValueBtn": return addValue();
      case "draftBtn": {
        const cur = state.action.declaration.trim();
        state.action.declaration = draftDeclaration();
        const ta = $('[data-k="action.declaration"]');
        if (ta) ta.value = state.action.declaration;
        save(); toast(cur ? "下書きで書き換えました" : "下書きをつくりました。自分の言葉に直してみてください");
        return;
      }
      case "printBtn": return window.print();
      case "copyBtn": {
        const text = toText();
        const fallback = () => {
          const ta = $("#copyFallback");
          ta.value = text; ta.hidden = false; ta.focus(); ta.select();
          toast("選択されたテキストをコピーしてください");
        };
        try {
          navigator.clipboard.writeText(text).then(() => toast("コピーしました"), fallback);
        } catch (_) { fallback(); }
        return;
      }
      case "saveCardBtn": return saveCard();
      case "toCardBtn": return $("#cardMaker")?.scrollIntoView({ behavior: "smooth", block: "start" });
      case "inAppClose": inAppDismissed = true; $("#inAppNotice")?.remove(); return;
      case "saveViewClose": return closeSaveView();
      case "shotModeBtn": return openShotMode();
      case "phraseAgainBtn": return makePhrases({ again: true });
      case "txtBtn": return download(`roadmap2027${state.name ? "_" + state.name : ""}.txt`, toText(), "text/plain;charset=utf-8");
      case "backupBtn": return download(`roadmap2027_backup.json`, JSON.stringify(state, null, 2), "application/json");
      case "valuesResetBtn": $("#valuesResetConfirm").hidden = false; $("#valuesResetCancel").focus(); return;
      case "valuesResetCancel": $("#valuesResetConfirm").hidden = true; $("#valuesResetBtn")?.focus(); return;
      case "valuesResetYes":
        state.values = [];
        save(); render({ scroll: false }); toast("選び直せます");
        $("#valueChips button")?.focus();
        return;
      case "resetBtn": $("#resetConfirm").hidden = false; return;
      case "resetCancel": $("#resetConfirm").hidden = true; return;
      case "resetYes":
        state = defaultState();
        try { localStorage.removeItem(STORAGE_KEY); } catch (_) {}
        render(); toast("リセットしました");
        return;
    }
  });

  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && $("#shareGate")) { closeShareGate(); return; }
    if (e.key === "Escape" && $("#shotMode")) { closeShotMode(); return; }
    if (e.key === "Escape" && $("#saveView")) { closeSaveView(); return; }
    if (e.key === "Enter" && e.target.id === "newValue") { e.preventDefault(); addValue(); }
    if ((e.key === "Enter" || e.key === " ") && e.target.classList?.contains("brand")) { e.preventDefault(); go(0); }
  });

  document.addEventListener("change", (e) => {
    if (e.target.id !== "importFile" || !e.target.files[0]) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        state = merge(defaultState(), JSON.parse(reader.result));
        save(); render(); toast("読み込みました");
      } catch (_) { toast("ファイルを読み込めませんでした"); }
    };
    reader.readAsText(e.target.files[0]);
  });

  function addValue() {
    const input = $("#newValue");
    const v = input.value.trim();
    if (!v) return;
    if (!allValues().includes(v)) state.customValues.push(v);
    if (!state.values.includes(v) && state.values.length < MAX_VALUES) state.values.push(v);
    else if (!state.values.includes(v)) toast(`選べるのは${MAX_VALUES}つまでです`);
    save(); render({ scroll: false });
    $("#newValue")?.focus();
  }

  // ---------- boot ----------
  render({ scroll: false });
})();

