const LIB = "__REVIEW_DATA__";
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s ?? "").replace(
      /[&<>"']/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
    );
let current = LIB.records[0],
  tab = "comments",
  filter = "all",
  selected = -1,
  variant = "revision";
const NOTEKEY = "ielts-essay-review-notes-v1";
let notes = {};
try {
  const x = JSON.parse(localStorage.getItem(NOTEKEY) || "{}");
  if (x && typeof x === "object" && !Array.isArray(x)) notes = x;
} catch {}
function inline(s) {
  let t = esc(s);
  t = t.replace(/!\[\[([^\]|]+)(?:\|[^\]]+)?\]\]/g, (_, name) =>
    LIB.images[name]
      ? `<img loading="lazy" src="${LIB.images[name]}" alt="${esc(name)}">`
      : `<div class="missing">原档案引用的图片未找到：${esc(name)}</div>`,
  );
  t = t.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/`([^`]+)`/g, "<code>$1</code>");
  t = t.replace(
    /\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g,
    (_, label, url) => `<a href="${url}" target="_blank" rel="noopener">${label}</a>`,
  );
  return t;
}
function md(s) {
  let lines = String(s || "")
      .replace(/^---\n[\s\S]*?\n---\n/, "")
      .split("\n"),
    out = "",
    p = [],
    table = [];
  function flush() {
    if (p.length) {
      out += "<p>" + inline(p.join("\n")).replace(/\n/g, "<br>") + "</p>";
      p = [];
    }
    if (table.length) {
      const rows = table.filter((l) => !/^\|[\s:|\-]+\|?$/.test(l));
      out +=
        '<div style="overflow:auto"><table>' +
        rows
          .map(
            (r, i) =>
              "<tr>" +
              r
                .replace(/^\||\|$/g, "")
                .split("|")
                .map((c) => `<${i ? "td" : "th"}>${inline(c.trim())}</${i ? "td" : "th"}>`)
                .join("") +
              "</tr>",
          )
          .join("") +
        "</table></div>";
      table = [];
    }
  }
  for (const l of lines) {
    if (l.startsWith("|")) {
      if (p.length) flush();
      table.push(l);
      continue;
    }
    if (table.length) flush();
    if (!l.trim()) {
      flush();
      continue;
    }
    if (/^#{1,4} /.test(l)) {
      flush();
      out += "<h3>" + inline(l.replace(/^#+ /, "")) + "</h3>";
    } else if (/^>/.test(l)) {
      flush();
      out += "<blockquote>" + inline(l.replace(/^>\s?/, "")) + "</blockquote>";
    } else if (/^[-*] /.test(l)) {
      flush();
      out += "<p>• " + inline(l.slice(2)) + "</p>";
    } else {
      p.push(l);
    }
  }
  flush();
  return out;
}
function tokens(s) {
  return s.match(/\s+|[A-Za-z0-9]+(?:['’][A-Za-z]+)*|[^\sA-Za-z0-9]/g) || [];
}
function diff(a, b, level) {
  let x = tokens(a),
    y = tokens(b);
  if (x.length * y.length > 500000) return [esc(a), esc(b)];
  const d = Array.from({ length: x.length + 1 }, () => new Uint16Array(y.length + 1));
  for (let i = x.length - 1; i >= 0; i--)
    for (let j = y.length - 1; j >= 0; j--)
      d[i][j] = x[i] === y[j] ? d[i + 1][j + 1] + 1 : Math.max(d[i + 1][j], d[i][j + 1]);
  let i = 0,
    j = 0,
    o = "",
    n = "";
  while (i < x.length || j < y.length) {
    if (i < x.length && j < y.length && x[i] === y[j]) {
      o += esc(x[i++]);
      n += esc(y[j++]);
    } else if (j < y.length && (i === x.length || d[i][j + 1] >= d[i + 1][j])) {
      n += '<span class="changed">' + esc(y[j++]) + "</span>";
    } else {
      o += '<mark class="mark ' + level + '">' + esc(x[i++]) + "</mark>";
    }
  }
  return [o, n];
}
function originalMarkup(c) {
  if (!c.marks) return diff(c.original, c.corrected, c.level)[0];
  let a = [];
  for (const [text, level] of c.marks) {
    const i = c.original.indexOf(text);
    if (i >= 0) a.push({ i, end: i + text.length, level });
  }
  a.sort((x, y) => x.i - y.i);
  let p = 0,
    out = "";
  for (const m of a) {
    if (m.i < p) continue;
    out +=
      esc(c.original.slice(p, m.i)) +
      '<mark class="mark ' +
      m.level +
      '">' +
      esc(c.original.slice(m.i, m.end)) +
      "</mark>";
    p = m.end;
  }
  return out + esc(c.original.slice(p));
}
function comments() {
  let labels = { red: "明确错误", orange: "表达需调整", blue: "可选升级", green: "值得保留" };
  let cards = current.cards || [],
    strengths = current.strengths || [];
  let filters =
    '<div class="filters">' +
    [
      ["all", "全部"],
      ["red", "错误"],
      ["orange", "表达"],
      ["blue", "升级"],
      ["green", "保留"],
    ]
      .map(
        ([k, t]) =>
          `<button class="${k === "all" ? "btn" : k} ${filter === k ? "active" : ""}" data-filter="${k}">${t} ${k === "all" ? cards.length + strengths.length : k === "green" ? strengths.length + cards.filter((c) => c.level === "green").length : cards.filter((c) => c.level === k).length}</button>`,
      )
      .join("") +
    "</div>";
  let out = cards
    .map((c, i) => {
      if (filter !== "all" && filter !== c.level) return "";
      let [, next] = diff(c.original, c.corrected, c.level);
      return `<article class="card ${selected === i ? "selected" : ""}" id="card-${i}"><div class="cardhead ${c.level}"><span>${i + 1} · ${esc(c.label || labels[c.level])}</span><button class="btn" data-locate="${i}" style="font-size:11px;padding:0 6px">定位原文</button></div><div class="cardbody"><span class="label">原文</span><div class="en">${esc(c.original || "详见左侧原文／截图")}</div><div class="revised"><span class="label">修改建议 · 蓝色为改动</span><div class="en">${next}</div></div><div class="explain md">${md(c.note)}</div>${c.upgrade ? `<div class="upgrade"><span class="label">进一步提升 · 可选，可能调整内容</span><div class="en">${esc(c.upgrade)}</div></div>` : ""}${c.pattern ? `<div class="pattern"><span class="label">可复用表达</span>${esc(c.pattern)}</div>` : ""}</div></article>`;
    })
    .join("");
  if (filter === "all" || filter === "green")
    out += strengths
      .map(
        ([a, b]) =>
          `<article class="card"><div class="cardhead green">值得保留</div><div class="cardbody"><div class="en">${esc(a)}</div><p>${esc(b)}</p></div></article>`,
      )
      .join("");
  return (
    filters +
    (out ||
      '<div class="empty">此分类暂无记录。历史批改未自动划分为红色错误，完整说明仍保留。</div>')
  );
}
function legacyDetail() {
  document
    .querySelectorAll("[data-tab]")
    .forEach((b) => b.classList.toggle("active", b.dataset.tab === tab));
  let r = current,
    out = "";
  if (tab === "comments") out = comments();
  if (tab === "expressions") {
    out =
      '<section class="box"><h2>搭配、句式与使用条件</h2><p class="small">先看意思与语境，再选择表达；不机械替换同义词。</p>' +
      (r.expressions || [])
        .map(
          ([a, b, c]) =>
            `<div class="upgrade"><strong>${esc(a)}</strong><div class="en">${esc(b)}</div><p class="small">${esc(c)}</p></div>`,
        )
        .join("") +
      '<div class="md">' +
      md(r.expressionsMarkdown || "") +
      "</div></section>";
    if (!(r.expressions || []).length && !r.expressionsMarkdown)
      out += '<div class="empty">此档案没有独立表达卡。可从逐句修改中复习。</div>';
  }
  if (tab === "compare") {
    out =
      '<div class="notice">' +
      esc(r.scope) +
      '</div><div class="subnav">' +
      [
        ["original", "原文"],
        ["revision", "修正版"],
        ["upgrade", "提升／参考改写"],
      ]
        .map(
          ([k, t]) =>
            `<button class="btn ${variant === k ? "active" : ""}" data-variant="${k}">${t}</button>`,
        )
        .join("") +
      "</div>";
    let v = r[variant] || "";
    out +=
      '<section class="box">' +
      (v
        ? r.new || (variant === "original" && !v.includes("![["))
          ? '<div class="variant">' + esc(v) + "</div>"
          : '<div class="md">' + md(v) + "</div>"
        : '<div class="empty">此历史档案未保存这个版本。未把内容重构稿标为保守修正版。</div>') +
      "</section>";
  }
  if (tab === "practice")
    out =
      '<section class="box"><h2>针对性复写</h2><div class="md">' +
      md(r.exercise || "此早期记录没有单独复写题；先复述一条修改规则，再脱离原文造句。") +
      '</div></section><section class="box"><h2>我的复习笔记</h2><p class="small">写一个新句子，或记录下次检查的要点。笔记保存于当前浏览器，建议定期备份。</p><textarea id="note" aria-label="本篇复习笔记">' +
      esc(notes[r.id] || "") +
      '</textarea><span class="status" id="noteStatus">' +
      (notes[r.id] ? "已载入本篇笔记" : "尚未记录") +
      '</span><div class="toolrow"><label class="btn">恢复笔记备份<input id="importNotes" type="file" accept="application/json" hidden></label></div></section>';
  if (tab === "source")
    out =
      '<section class="box"><h2>原始档案与记录边界</h2><p>' +
      esc(
        r.new
          ? "本次提交于2026-10-31；原文完整保留，用时未提供。"
          : "完整源文件已复制归档，旧批改的判断、日期和改写说明保留在下方。本次不据修改条数重新计算旧分数。",
      ) +
      '</p><div class="md">' +
      md(r.raw || "## 原文\n\n" + r.original) +
      "</div></section>";
  $("detail").innerHTML = out;
}
function reveal(el, pane, center = false) {
  if (innerWidth <= 800) {
    el.scrollIntoView({ behavior: "instant", block: "nearest" });
    return;
  }
  pane.scrollTo({
    top:
      pane.scrollTop +
      el.getBoundingClientRect().top -
      pane.getBoundingClientRect().top -
      (center ? pane.clientHeight / 3 : 55),
    behavior: "instant",
  });
}
function download(name, body) {
  const a = document.createElement("a"),
    url = URL.createObjectURL(new Blob([body], { type: "text/plain;charset=utf-8" }));
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}
$("search").addEventListener("input", list);
$("kind").addEventListener("change", list);
document.addEventListener("click", (e) => {
  let b = e.target.closest("button,[data-card]");
  if (!b) return;
  if (b.dataset.id) choose(b.dataset.id);
  if (b.dataset.tab) {
    tab = b.dataset.tab;
    detail();
  }
  if (b.dataset.filter) {
    filter = b.dataset.filter;
    detail();
  }
  if (b.dataset.variant) {
    variant = b.dataset.variant;
    detail();
  }
  if (b.dataset.card !== undefined) locate(Number(b.dataset.card), true);
  if (b.dataset.locate !== undefined) locate(Number(b.dataset.locate), false);
});
document.addEventListener("keydown", (e) => {
  if ((e.key === "Enter" || e.key === " ") && e.target.dataset.card !== undefined) {
    e.preventDefault();
    locate(Number(e.target.dataset.card), true);
  }
});
document.addEventListener("input", (e) => {
  if (e.target.id !== "note") return;
  notes[current.id] = e.target.value;
  try {
    localStorage.setItem(NOTEKEY, JSON.stringify(notes));
    $("noteStatus").textContent = "笔记已保存";
  } catch {
    $("noteStatus").textContent = "浏览器无法保存，请用上方按钮备份笔记";
  }
});
document.addEventListener("change", async (e) => {
  if (e.target.id !== "importNotes" || !e.target.files[0]) return;
  try {
    const f = e.target.files[0];
    if (f.size > 2000000) throw Error("文件过大");
    const d = JSON.parse(await f.text());
    if (
      d.format !== "ielts-essay-review-notes-v1" ||
      !d.notes ||
      typeof d.notes !== "object" ||
      Array.isArray(d.notes) ||
      Object.values(d.notes).some((x) => typeof x !== "string")
    )
      throw Error("不是有效的笔记备份");
    if (!confirm("恢复将合并笔记；相同作文的笔记会由备份内容替换，请先备份当前笔记。")) return;
    notes = { ...notes, ...d.notes };
    localStorage.setItem(NOTEKEY, JSON.stringify(notes));
    detail();
  } catch (err) {
    alert("导入失败：" + err.message);
  }
});
$("backup").onclick = () =>
  download("writing-review-notes.json", JSON.stringify({ format: NOTEKEY, notes }, null, 2));
$("export").onclick = () => {
  const r = current;
  let s =
    r.raw ||
    "# " +
      r.title +
      "\n\n## 题目\n\n" +
      r.prompt +
      "\n\n## 原文\n\n" +
      r.original +
      "\n\n## 四项估分\n\n" +
      r.scores.map(([a, b, c]) => `${a}: ${b} — ${c}`).join("\n") +
      "\n\n## 逐句修改\n\n" +
      r.cards
        .map(
          (c, i) =>
            `### ${i + 1}\n\n原句：${c.original}\n\n修改：${c.corrected}\n\n说明：${c.note}\n\n提升：${c.upgrade || "无额外提升"}\n`,
        )
        .join("\n") +
      "\n## 修正版\n\n" +
      r.scope +
      "\n\n" +
      r.revision +
      "\n\n## 提升版\n\n" +
      r.upgrade +
      "\n\n## 复写\n\n" +
      r.exercise;
  if (notes[r.id]) s += "\n\n## 我的复习笔记\n\n" + notes[r.id];
  download(r.id + "-复盘.md", s);
};
