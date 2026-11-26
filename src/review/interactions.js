function wordCount(s) {
  return s.trim() ? s.trim().split(/\s+/).length : 0;
}
let selectedWord = -1;
function list() {
  const q = $("search").value.trim().toLowerCase(),
    k = $("kind").value;
  const arr = LIB.records.filter(
    (r) =>
      (k === "all" || (k === "personal" && r.private) || (k === "new" && r.new) || r.task === k) &&
      (!q || r.title.toLowerCase().includes(q)),
  );
  $("listCount").textContent = arr.length + " / " + LIB.records.length + " 条档案";
  $("essayList").innerHTML = arr
    .map(
      (r) =>
        `<button class="entry ${r.id === current.id ? "active" : ""}" data-id="${esc(r.id)}"><strong>${esc(r.title)}</strong><span>${r.task} · ${esc(r.band)}</span></button>`,
    )
    .join("");
}
function reportText() {
  return current.originalTranscript || current.original;
}
function wordSpans(s, items, mode) {
  let spans = [];
  items.forEach((v, i) => {
    const text = v.source;
    let p = 0;
    while ((p = s.toLowerCase().indexOf(text.toLowerCase(), p)) >= 0) {
      const before = s[p - 1] || "",
        after = s[p + text.length] || "";
      if (!/[A-Za-z]/.test(before) && !/[A-Za-z]/.test(after))
        spans.push({ start: p, end: p + text.length, i });
      p += text.length;
    }
  });
  spans.sort((a, b) => a.start - b.start || b.end - a.end);
  let pos = 0,
    out = "";
  for (const x of spans) {
    if (x.start < pos) continue;
    out +=
      esc(s.slice(pos, x.start)) +
      `<span tabindex="0" role="button" aria-label="查看${mode === "synonyms" ? "近义词" : "话题搭配"} ${esc(items[x.i].source)}" class="wordlink ${mode === "synonyms" ? "blue" : "purple"} ${selectedWord === x.i ? "selected" : ""}" data-word="${x.i}" data-wordmode="${mode}">${esc(s.slice(x.start, x.end))}</span>`;
    pos = x.end;
  }
  return out + esc(s.slice(pos));
}
function original() {
  const s = reportText();
  if (!s) {
    $("original").innerHTML =
      current.contentKind === "reference"
        ? '<div class="empty">参考范文暂缺，可以先根据题目独立练习。</div>'
        : '<div class="empty">此记录尚无正文。</div>';
    $("words").textContent = "原文缺失";
    return;
  }
  if (s.includes("![[") && !current.private) {
    const names = [...s.matchAll(/!\[\[([^\]]+)\]\]/g)].map((m) => m[1]);
    $("original").innerHTML = names
      .filter((n) => LIB.images[n])
      .map(
        (n) =>
          `<img style="width:100%;height:auto;cursor:zoom-in;margin-bottom:10px" src="${LIB.images[n]}" alt="${esc(n)}" data-picture="${esc(n)}">`,
      )
      .join("");
    $("words").textContent = "截图原文";
    return;
  }
  $("words").textContent = "Word count: " + wordCount(s);
  if (tab === "synonyms" || tab === "topics") {
    $("original").innerHTML = wordSpans(
      s,
      tab === "synonyms" ? current.synonyms : current.topicPhrases,
      tab,
    );
    return;
  }
  let ranges = [];
  current.cards.forEach((c, i) => {
    if (!c.original) return;
    const p = s.indexOf(c.original);
    if (p >= 0) ranges.push({ start: p, end: p + c.original.length, c, i });
  });
  ranges.sort((a, b) => a.start - b.start || b.end - a.end);
  let pos = 0,
    out = "";
  for (const x of ranges) {
    if (x.start < pos) continue;
    out +=
      esc(s.slice(pos, x.start)) +
      `<span tabindex="0" role="button" aria-label="查看第${x.i + 1}${current.contentKind === "reference" ? "段讲解" : "条修改"}" class="sentence mark ${x.c.level} ${selected === x.i ? "selected" : ""}" data-card="${x.i}">${esc(s.slice(x.start, x.end))}</span>`;
    pos = x.end;
  }
  out += esc(s.slice(pos));
  $("original").innerHTML = out;
}
function comments() {
  if (current.contentKind === "reference") {
    return current.cards.length
      ? current.cards
          .map(
            (card, index) =>
              `<article class="card blue ${selected === index ? "selected" : ""}" id="card-${index}" data-selectcard="${index}"><div class="cardhead blue">段落 ${index + 1}</div><div class="cardbody"><div class="origin">${esc(card.original)}</div><div class="explain">${esc(card.note)}</div></div></article>`,
          )
          .join("")
      : '<div class="empty">参考范文暂缺，可先根据题目独立练习。</div>';
  }
  const labels = { red: "● 严重错误", orange: "⚠ 警告", blue: "表达提升", green: "值得保留" };
  let out = current.cards
    .map((c, i) => {
      const [, next] = diff(c.original, c.corrected, c.level);
      return `<article class="card ${c.level} ${selected === i ? "selected" : ""}" id="card-${i}" data-selectcard="${i}"><div class="cardhead ${c.level}">${labels[c.level]}</div><div class="cardbody"><div class="origin"><span class="label">原文</span>${esc(c.original || "详见左侧原文截图")}</div><div class="revised"><span class="label">建议</span>${next}</div><div class="explain md">${md(c.note)}</div>${c.upgrade || c.pattern ? `<details><summary>更多表达与改写说明</summary>${c.upgrade ? "<p>" + esc(c.upgrade) + "</p>" : ""}${c.pattern ? "<p>" + esc(c.pattern) + "</p>" : ""}</details>` : ""}</div></article>`;
    })
    .join("");
  if (current.strengths)
    out += current.strengths
      .map(
        ([a, b]) =>
          `<article class="card green"><div class="cardhead green">值得保留</div><div class="cardbody"><div>${esc(a)}</div><div class="explain">${esc(b)}</div></div></article>`,
      )
      .join("");
  return out || '<div class="empty">此档案没有可核实的逐句记录，可查看原始档案。</div>';
}
function synonyms() {
  return (
    current.synonyms
      .map(
        (v, i) =>
          `<article class="vocab-card ${selectedWord === i ? "selected" : ""}" id="vocab-${i}" data-word="${i}" data-wordmode="synonyms" tabindex="0" role="button" aria-label="定位原词 ${esc(v.source)}"><div class="vocab-heading"><strong>${esc(v.source)}</strong> 的同义词建议</div><div class="chips">${v.alternatives.map((t) => `<button class="chip" data-word="${i}" data-wordmode="synonyms">${esc(t)}</button>`).join("")}</div></article>`,
      )
      .join("") || '<div class="empty">此档案没有可从原文核实的近义词条目。</div>'
  );
}
function topics() {
  return (
    current.topicPhrases
      .map(
        (v, i) =>
          `<article class="topic-card ${selectedWord === i ? "selected" : ""}" id="vocab-${i}" data-word="${i}" data-wordmode="topics" tabindex="0" role="button" aria-label="定位搭配 ${esc(v.source)}"><div class="topic-head"><span>${esc(v.source)}</span><span class="topic-tag">${esc(v.category)}</span></div><div class="topic-line">释义<span>${esc(v.meaning)}</span></div><div class="topic-line">例句<span>${esc(v.example)}</span></div></article>`,
      )
      .join("") || '<div class="empty">此档案没有可从原文核实的话题搭配。</div>'
  );
}
function detail() {
  const scroll = $("original").scrollTop;
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  $("modeHint").textContent =
    tab === "synonyms"
      ? "（点击词语查看同义词建议）"
      : tab === "topics"
        ? "（点击词组查看释义和例句）"
        : current.contentKind === "reference"
          ? "（点击段落查看阅读提示）"
          : "（点击句子查看批改建议）";
  if (tab === "comments") $("detail").innerHTML = comments();
  else if (tab === "synonyms") $("detail").innerHTML = synonyms();
  else if (tab === "topics") $("detail").innerHTML = topics();
  else legacyDetail();
  original();
  $("original").scrollTop = scroll;
}
function scores() {
  const ss = current.scores?.length ? current.scores : current.reportScores || [];
  const order = [current.task === "Task 1" ? "TA" : "TR", "CC", "LR", "GRA"];
  $("scores").innerHTML = order
    .map((key) => {
      const row = ss.find((x) => x[0] === key);
      return `<div><span>${key}</span><b>${row?.[1] ?? "—"}</b></div>`;
    })
    .join("");
  $("scoreEvidence").innerHTML = ss.length
    ? ss.map(([a, b, c]) => `<p><strong>${a} ${b ?? "—"}：</strong>${esc(c)}</p>`).join("")
    : current.scoreMarkdown
      ? '<details><summary>查看原评分记录</summary><div class="md">' +
        md(current.scoreMarkdown) +
        "</div></details>"
      : "四项分数未在原档案完整保存，未根据总分反推。";
}
function render() {
  selected = -1;
  selectedWord = -1;
  filter = "all";
  variant = current.revision ? "revision" : "upgrade";
  const isReference = current.contentKind === "reference";
  $("title").textContent = current.title + (isReference ? " · 参考范文" : " · 作文测评报告");
  $("essayHeading").textContent = isReference ? "参考范文" : "作文内容";
  $("commentsLabel").textContent = isReference ? "段落讲解" : "批改";
  $("assessmentTitle").textContent = isReference ? "资料说明" : "综合评价";
  $("scoreBanner").hidden = isReference;
  $("scoreEvidenceTitle").hidden = isReference;
  $("scoreEvidence").hidden = isReference;
  $("comparisonButton").hidden = isReference;
  const recordedBand = current.band.match(/\d(?:\.\d)?(?:[–-]\d(?:\.\d)?)?/);
  const band = recordedBand ? recordedBand[0] : "—";
  $("band").textContent = band;
  $("band").classList.toggle("long", band.length > 4);
  $("meta").textContent = [
    current.recordDate,
    current.time,
    isReference ? "学习参考资料" : current.private ? "个人作答 · AI估分供参考" : "人工批改记录",
  ]
    .filter(Boolean)
    .join(" · ");
  $("dataNotice").textContent = isReference
    ? "参考稿供学习表达与组织方式使用。近义词需结合具体语境，来源与许可详见项目说明。"
    : current.private
      ? "此作答来自当前浏览器的个人资料库。AI估分不代表官方考试结果。"
      : "示例用于演示人工批改记录。";
  const scoreRows = current.scores?.length ? current.scores : current.reportScores || [];
  const assessment = current.new
    ? current.summary
    : scoreRows.length
      ? scoreRows[0][2]
      : current.originalTranscript
        ? "原文已按保存的截图转录，可点击高亮词语查看近义词和搭配。原始截图仍独立保存，可在左侧缩略图中放大查看；历史评分未重新评定。"
        : current.summary;
  $("summary").innerHTML = "<p>" + esc(assessment).replace(/\n/g, "<br>") + "</p>";
  let prompt = current.prompt
    .replace(/!\[\[[^\]]+\]\]/g, "")
    .trim()
    .replace(/^>\s*/gm, "");
  $("prompt").innerHTML = prompt ? md(prompt) : '<span class="noimage">此题以图片提供，请查看下方题目附图。</span>';
  let pics = [...current.prompt.matchAll(/!\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g)].map((m) => m[1]);
  if (current.originalTranscript)
    pics.push(...[...current.original.matchAll(/!\[\[([^\]]+)\]\]/g)].map((m) => m[1]));
  $("attachments").innerHTML = pics.length
    ? pics
        .filter((n) => LIB.images[n])
        .map(
          (n) =>
            `<img class="thumb" src="${LIB.images[n]}" alt="${esc(n)}" data-picture="${esc(n)}">`,
        )
        .join("")
    : '<span class="noimage">暂无附图</span>';
  $("commentCount").textContent = current.cards.length + (current.strengths || []).length;
  $("synonymCount").textContent = current.synonyms.length;
  $("topicCount").textContent = current.topicPhrases.length;
  scores();
  detail();
  list();
  $("original").scrollTop = 0;
  $("detail").scrollTop = 0;
}
function choose(id) {
  const r = LIB.records.find((r) => r.id === id);
  if (!r) return;
  current = r;
  tab = "comments";
  history.replaceState(null, "", "#" + encodeURIComponent(r.id));
  $("library").open = false;
  render();
}
function locate(i, fromOriginal) {
  selected = i;
  selectedWord = -1;
  tab = "comments";
  detail();
  const c = $("card-" + i);
  if (c) reveal(c, $("detail"));
  if (!fromOriginal) {
    const x = document.querySelector(`[data-card="${i}"]`);
    if (x) reveal(x, $("original"), true);
  }
}
function selectWord(i, mode, fromOriginal) {
  selectedWord = i;
  selected = -1;
  tab = mode;
  detail();
  const card = $("vocab-" + i);
  if (card) reveal(card, $("detail"));
  if (!fromOriginal) {
    const x = $("original").querySelector(`[data-word="${i}"]`);
    if (x) reveal(x, $("original"), true);
  }
}
document.addEventListener("click", (e) => {
  const w = e.target.closest("[data-word]");
  if (w) {
    selectWord(Number(w.dataset.word), w.dataset.wordmode, !!w.closest("#original"));
    return;
  }
  const c = e.target.closest("[data-selectcard]");
  if (c && !e.target.closest("summary,details")) {
    locate(Number(c.dataset.selectcard), false);
    return;
  }
  const img = e.target.closest("[data-picture]");
  if (img) {
    $("largeImage").src = LIB.images[img.dataset.picture];
    $("imageOverlay").hidden = false;
  }
  if (e.target.id === "closeImage" || e.target.id === "imageOverlay")
    $("imageOverlay").hidden = true;
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") $("imageOverlay").hidden = true;
  if ((e.key === "Enter" || e.key === " ") && e.target.dataset.word !== undefined) {
    e.preventDefault();
    selectWord(
      Number(e.target.dataset.word),
      e.target.dataset.wordmode,
      !!e.target.closest("#original"),
    );
  }
});
