"use strict";
const byId = (id) => document.getElementById(id);
const escapeText = (value) =>
  String(value ?? "").replace(
    /[&<>"']/g,
    (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[char],
  );
const configKey = "ielts-writing-lab-api-config-v1";
const labels = { draft: "草稿", saved: "已保存", analyzed: "已分析" };
let workspace = { format: WritingLab.FORMAT, questions: [], attempts: [] };
let question;
let attempt;
let expected = { question: null, attempt: null };
let dirty = false;
let busy = false;
let saving = false;
let controller;

function message(text, error = false) {
  byId("workspaceStatus").textContent = text;
  byId("workspaceStatus").classList.toggle("error", error);
}
function downloadFile(name, value) {
  const url = URL.createObjectURL(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json;charset=utf-8" }),
  );
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
function discardChanges() {
  return !dirty || confirm("当前编辑尚未保存。要离开这份草稿吗？");
}
function makeAttempt(questionId, essay = "") {
  const now = new Date().toISOString();
  return {
    id: "a-" + crypto.randomUUID(),
    questionId,
    essay,
    status: "draft",
    analyses: [],
    createdAt: now,
    updatedAt: now,
  };
}
function newQuestion() {
  if (!discardChanges()) return;
  const now = new Date().toISOString();
  question = {
    id: "q-" + crypto.randomUUID(),
    title: "",
    task: "Task 1",
    kind: "chart",
    topic: "",
    promptText: "",
    images: [],
    createdAt: now,
    updatedAt: now,
  };
  attempt = makeAttempt(question.id);
  expected = { question: null, attempt: null };
  dirty = false;
  renderEditor();
  message("新题目可填写文字、上传图片，或同时提供。正文请输入文字。");
}
function fillKinds() {
  const task = byId("questionTask").value;
  byId("questionKind").innerHTML = Object.entries(WritingLab.KINDS[task])
    .map(([key, label]) => `<option value="${key}">${label}</option>`)
    .join("");
}
function lockedQuestion() {
  return workspace.attempts.some(
    (item) => item.questionId === question.id && item.status !== "draft",
  );
}
function updateLocks() {
  const locked = busy || saving;
  for (const element of document.querySelectorAll("button,input,select,textarea"))
    element.disabled = locked;
  byId("cancelAnalysis").hidden = !busy;
  byId("cancelAnalysis").disabled = !busy;
  for (const element of byId("questionFields").querySelectorAll("input,select,textarea"))
    element.disabled = locked || lockedQuestion();
  byId("essayText").readOnly = attempt.analyses.length > 0;
  byId("loadEssay").disabled = locked || attempt.analyses.length > 0;
  byId("saveDraft").disabled = locked || attempt.analyses.length > 0;
  byId("saveEssay").disabled = locked || attempt.analyses.length > 0;
  renderImages();
}
function renderImages() {
  byId("questionPreview").innerHTML = question.images
    .map(
      (image, index) =>
        `<div class="image-card"><img src="${image.dataUrl}" alt="题图${index + 1}，点击放大" tabindex="0" role="button" data-zoom="${image.id}"><small>题图 ${index + 1}</small>${lockedQuestion() ? "" : `<button type="button" data-remove-image="${image.id}" ${busy ? "disabled" : ""}>移除</button>`}</div>`,
    )
    .join("");
}
function renderList() {
  const query = byId("workspaceSearch").value.toLowerCase().trim();
  const taskFilter = byId("filterTask").value;
  const statusFilter = byId("filterStatus").value;
  const kindFilter = byId("filterKind").value;
  const questions = new Map(workspace.questions.map((item) => [item.id, item]));
  const rows = [...workspace.attempts]
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .filter((item) => {
      const topic = questions.get(item.questionId);
      return (
        (taskFilter === "all" || topic.task === taskFilter) &&
        (statusFilter === "all" || item.status === statusFilter) &&
        (kindFilter === "all" || topic.kind === kindFilter) &&
        (!query ||
          [topic.title, topic.topic, topic.promptText, item.essay]
            .join(" ")
            .toLowerCase()
            .includes(query))
      );
    });
  byId("attemptList").innerHTML =
    rows
      .map((item) => {
        const topic = questions.get(item.questionId);
        const number =
          workspace.attempts
            .filter((other) => other.questionId === item.questionId)
            .sort((a, b) => a.createdAt.localeCompare(b.createdAt))
            .findIndex((other) => other.id === item.id) + 1;
        return `<button class="entry ${item.id === attempt?.id ? "active" : ""}" data-attempt="${item.id}"><strong>${escapeText(topic.title || "未命名题目")}</strong><small>${topic.task} · ${WritingLab.KINDS[topic.task][topic.kind]} · 第${number}次</small><small>${labels[item.status]} · ${topic.images.length}张题图 · ${item.updatedAt.slice(0, 10)}</small></button>`;
      })
      .join("") || '<p class="hint">尚无匹配作答。可新建题目或导入工作区备份。</p>';
}
function renderResults() {
  const latest = attempt.analyses.at(-1);
  byId("resultPanel").hidden = !latest;
  if (!latest) return;
  byId("analysisHistory").textContent =
    `共${attempt.analyses.length}次分析 · 最新模型 ${latest.model || "外部结果"} · ${latest.createdAt.slice(0, 16).replace("T", " ")}`;
  byId("analysisSummary").textContent = latest.result.summary;
  byId("openReport").href = "review/index.html#" + encodeURIComponent("local-" + attempt.id);
}
function renderEditor() {
  byId("questionTask").value = question.task;
  fillKinds();
  byId("questionKind").value = question.kind;
  byId("questionTitle").value = question.title;
  byId("questionTopic").value = question.topic;
  byId("questionText").value = question.promptText;
  byId("essayText").value = attempt.essay;
  countWords();
  renderList();
  renderResults();
  updateLocks();
}
function countWords() {
  const text = byId("essayText").value.trim();
  byId("essayWords").textContent = (text ? text.split(/\s+/).length : 0) + " words";
}
async function saveAttempt(status) {
  if (saving) throw new Error("正在保存，请稍候。");
  saving = true;
  updateLocks();
  try {
    const nextQuestion = structuredClone(question);
    const nextAttempt = structuredClone(attempt);
    if (!lockedQuestion()) {
      Object.assign(nextQuestion, {
        title: byId("questionTitle").value,
        topic: byId("questionTopic").value,
        task: byId("questionTask").value,
        kind: byId("questionKind").value,
        promptText: byId("questionText").value,
        updatedAt: new Date().toISOString(),
      });
    }
    nextAttempt.essay = byId("essayText").value;
    nextAttempt.status = nextAttempt.analyses.length ? "analyzed" : status;
    nextAttempt.updatedAt = new Date().toISOString();
    WritingLab.validateQuestion(nextQuestion);
    WritingLab.validateAttempt(nextAttempt, nextQuestion);
    await WritingStore.savePair(nextQuestion, nextAttempt, expected);
    question = nextQuestion;
    attempt = nextAttempt;
    expected = { question: question.updatedAt, attempt: attempt.updatedAt };
    workspace = await WritingStore.load();
    dirty = false;
    renderEditor();
    message("已保存到当前浏览器，题图和文字作答关联在同一题目下。");
    return { question: structuredClone(question), attempt: structuredClone(attempt) };
  } finally {
    saving = false;
    updateLocks();
  }
}
function readConfig() {
  const value = {
    protocol: byId("apiProtocol").value,
    endpoint: byId("apiEndpoint").value.trim(),
    model: byId("apiModel").value.trim(),
    authMode: byId("apiAuth").value,
    vision: byId("apiVision").checked,
    temperature: byId("apiTemperature").value === "" ? null : Number(byId("apiTemperature").value),
    tokenParameter: byId("apiTokenParameter").value,
    maxTokens: byId("apiMaxTokens").value === "" ? null : Number(byId("apiMaxTokens").value),
    timeoutSeconds: Number(byId("apiTimeout").value),
    jsonMode: byId("apiJsonMode").checked,
    promptOverride:
      byId("reviewPrompt").value === WritingLab.DEFAULT_PROMPT ? "" : byId("reviewPrompt").value,
  };
  const config = WritingLab.configFrom(value);
  if (config.endpoint) WritingLab.validateEndpoint(config.endpoint);
  const key = byId("apiKey").value;
  if (key && JSON.stringify(config).includes(key))
    throw new Error("配置内容中包含当前Key，请从URL或提示词中移除后再保存。");
  return config;
}
function fillConfig(value) {
  const config = WritingLab.configFrom(value);
  byId("apiProtocol").value = config.protocol;
  byId("apiEndpoint").value = config.endpoint;
  byId("apiModel").value = config.model;
  byId("apiAuth").value = config.authMode;
  byId("apiVision").checked = config.vision;
  byId("apiTemperature").value = config.temperature ?? "";
  byId("apiTokenParameter").value = config.tokenParameter;
  byId("apiMaxTokens").value = config.maxTokens ?? "";
  byId("apiTimeout").value = config.timeoutSeconds;
  byId("apiJsonMode").checked = config.jsonMode;
  byId("reviewPrompt").value = config.promptOverride || WritingLab.DEFAULT_PROMPT;
}
async function attachAnalysis(result, model, endpointOrigin) {
  WritingLab.validateAnalysis(result, attempt.essay, question.task);
  const updated = structuredClone(attempt);
  updated.analyses.push({
    id: "r-" + crypto.randomUUID(),
    createdAt: new Date().toISOString(),
    model,
    endpointOrigin,
    result,
  });
  updated.status = "analyzed";
  updated.updatedAt = new Date().toISOString();
  await WritingStore.savePair(question, updated, expected);
  attempt = updated;
  expected.attempt = attempt.updatedAt;
  workspace = await WritingStore.load();
  renderEditor();
}
async function analyze() {
  if (busy) return;
  let timeout;
  let timedOut = false;
  const apiKey = byId("apiKey").value.trim();
  try {
    await saveAttempt("saved");
    const config = readConfig();
    const endpoint = WritingLab.validateEndpoint(config.endpoint);
    if (config.authMode === "bearer" && !apiKey)
      throw new Error("请先输入API Key，或选择无需鉴权的服务。");
    const body = WritingLab.makeRequest(question, attempt, config);
    busy = true;
    controller = new AbortController();
    updateLocks();
    byId("analysisStatus").classList.remove("error");
    byId("analysisStatus").textContent =
      `正在发送当前题目、${question.images.length}张题图和作文到 ${endpoint.origin}，模型 ${config.model}。`;
    timeout = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, config.timeoutSeconds * 1000);
    const headers = { "Content-Type": "application/json" };
    if (config.authMode === "bearer") headers.Authorization = "Bearer " + apiKey;
    const response = await fetch(config.endpoint, {
      method: "POST",
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
      credentials: "omit",
      redirect: "error",
      referrerPolicy: "no-referrer",
      cache: "no-store",
    });
    if (!response.ok)
      throw new Error(
        `接口返回HTTP ${response.status}。请检查鉴权、模型、额度与服务商支持的参数。`,
      );
    const raw = await response.text();
    if (raw.length > 4000000) throw new Error("接口结果过大，未导入。");
    const result = WritingLab.parseResponse(JSON.parse(raw), attempt.essay, question.task, apiKey);
    if (controller.signal.aborted) throw new DOMException("Cancelled", "AbortError");
    await attachAnalysis(result, config.model, endpoint.origin);
    byId("analysisStatus").textContent =
      "分析已保存。可打开彩色复盘查看四项估分、逐句建议与改写。AI估分仅供学习参考。";
  } catch (error) {
    let detail =
      error.name === "AbortError"
        ? timedOut
          ? "请求超时，已有作答已保存。"
          : "已取消分析，已有作答已保存。"
        : error.message;
    if (error instanceof TypeError)
      detail = "无法连接接口。请检查地址、网络与服务商的浏览器跨域支持，也可使用终端入口。";
    if (apiKey) detail = detail.split(apiKey).join("[redacted]");
    byId("analysisStatus").textContent = detail;
    byId("analysisStatus").classList.add("error");
    byId("apiDetails").open = true;
  } finally {
    clearTimeout(timeout);
    busy = false;
    controller = null;
    updateLocks();
  }
}
async function imageFromFile(file) {
  if (!["image/png", "image/jpeg", "image/webp"].includes(file.type) || file.size > 5 * 1024 * 1024)
    throw new Error("题图应为5 MB以内的PNG、JPEG或WebP。");
  const bitmap = await createImageBitmap(file);
  try {
    if (bitmap.width * bitmap.height > 30000000)
      throw new Error("图片分辨率过高，请裁剪到题目区域后再上传。");
    const canvas = document.createElement("canvas");
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    canvas.getContext("2d").drawImage(bitmap, 0, 0);
    return { id: "image-" + crypto.randomUUID(), dataUrl: canvas.toDataURL(file.type, 0.95) };
  } finally {
    bitmap.close();
  }
}
async function jsonFile(input, maxSize = 120000000) {
  const file = input.files[0];
  if (!file || file.size > maxSize) throw new Error("请选择有效的JSON文件，文件大小超过限制。");
  return JSON.parse(await file.text());
}
function handle(action) {
  return async (event) => {
    try {
      await action(event);
    } catch (error) {
      message(error.message, true);
    }
  };
}
byId("essayForm").addEventListener(
  "submit",
  handle(async (event) => {
    event.preventDefault();
    await saveAttempt("saved");
  }),
);
byId("essayForm").addEventListener("input", () => {
  dirty = true;
  countWords();
  message("有未保存的编辑。可以先保存草稿，稍后继续。");
});
byId("questionTask").addEventListener("change", fillKinds);
byId("newQuestion").addEventListener("click", newQuestion);
byId("saveDraft").addEventListener(
  "click",
  handle(() => saveAttempt("draft")),
);
byId("newAttempt").addEventListener(
  "click",
  handle(async () => {
    if (!discardChanges()) return;
    if (!workspace.questions.some((item) => item.id === question.id))
      throw new Error("请先保存这道题目。");
    attempt = makeAttempt(question.id);
    expected.attempt = null;
    dirty = false;
    renderEditor();
    message("已为同一道题新建作答，题目和图片继续复用。");
  }),
);
byId("copyAttempt").addEventListener("click", () => {
  if (!discardChanges()) return;
  attempt = makeAttempt(question.id, byId("essayText").value);
  expected.attempt = null;
  dirty = true;
  renderEditor();
  message("已复制为新作答，先前的原文和分析保留在列表中。");
});
byId("attemptList").addEventListener("click", (event) => {
  const button = event.target.closest("[data-attempt]");
  if (!button || !discardChanges()) return;
  attempt = structuredClone(workspace.attempts.find((item) => item.id === button.dataset.attempt));
  question = structuredClone(workspace.questions.find((item) => item.id === attempt.questionId));
  expected = { question: question.updatedAt, attempt: attempt.updatedAt };
  dirty = false;
  renderEditor();
  message(
    attempt.analyses.length ? "当前作答已分析。修改正文时请先复制为新作答。" : "已载入题目及作答。",
  );
});
for (const id of ["workspaceSearch", "filterTask", "filterStatus", "filterKind"])
  byId(id).addEventListener("input", renderList);
byId("questionImages").addEventListener(
  "change",
  handle(async (event) => {
    const files = [...event.target.files];
    const targetQuestion = question.id;
    try {
      if (question.images.length + files.length > 5) throw new Error("每道题最多5张图片。");
      const images = await Promise.all(files.map(imageFromFile));
      if (question.id !== targetQuestion) throw new Error("题目已切换，请为当前题目重新选择图片。");
      const updated = { ...question, images: [...question.images, ...images] };
      WritingLab.validateQuestion(updated);
      question.images = updated.images;
      dirty = true;
      renderImages();
      message("题图已载入预览，保存草稿或作答后可跨刷新保留。");
    } finally {
      event.target.value = "";
    }
  }),
);
byId("questionPreview").addEventListener("click", (event) => {
  const imageId = event.target.dataset.zoom;
  if (imageId) {
    byId("zoomedQuestion").src = question.images.find((image) => image.id === imageId).dataUrl;
    byId("questionZoom").showModal();
  }
  const removeId = event.target.dataset.removeImage;
    if (removeId && !lockedQuestion() && !busy && !saving) {
    question.images = question.images.filter((image) => image.id !== removeId);
    dirty = true;
    renderImages();
  }
});
byId("closeQuestionZoom").addEventListener("click", () => byId("questionZoom").close());
byId("loadEssay").addEventListener("click", () => byId("essayFile").click());
byId("essayFile").addEventListener(
  "change",
  handle(async (event) => {
    const targetAttempt = attempt.id;
    const file = event.target.files[0];
    if (!file || file.size > 120000 || !/\.(txt|md)$/i.test(file.name))
      throw new Error("正文只接受文本或Markdown文件。");
    const text = await file.text();
    if (attempt.id !== targetAttempt) throw new Error("作答已切换，请重新选择正文文件。");
    byId("essayText").value = text;
    event.target.value = "";
    dirty = true;
    countWords();
  }),
);
byId("exportWorkspace").addEventListener(
  "click",
  handle(async () => downloadFile("writing-workspace.json", await WritingStore.load())),
);
byId("importWorkspace").addEventListener(
  "change",
  handle(async (event) => {
    try {
      const incoming = await jsonFile(event.target);
      await WritingStore.merge(incoming);
      workspace = await WritingStore.load();
      renderList();
      message("资料已合并，同ID的不同内容会拒绝覆盖。");
    } finally {
      event.target.value = "";
    }
  }),
);
byId("saveConfig").addEventListener(
  "click",
  handle(() => {
    localStorage.setItem(configKey, JSON.stringify(readConfig()));
    message("已保存不含Key的接口配置。");
  }),
);
byId("exportConfig").addEventListener(
  "click",
  handle(() => downloadFile("writing-api-config.json", readConfig())),
);
byId("importConfig").addEventListener(
  "change",
  handle(async (event) => {
    try {
      fillConfig(await jsonFile(event.target, 200000));
      message("配置已载入，API Key需单独填写。");
    } finally {
      event.target.value = "";
    }
  }),
);
byId("resetPrompt").addEventListener("click", () => {
  byId("reviewPrompt").value = WritingLab.DEFAULT_PROMPT;
});
byId("analyzeEssay").addEventListener("click", analyze);
byId("cancelAnalysis").addEventListener("click", () => controller?.abort());
byId("exportRequest").addEventListener(
  "click",
  handle(async () => {
    await saveAttempt("saved");
    const config = readConfig();
    // A request export is useful before choosing a provider, so use a local-only placeholder for validation.
    const requestConfig = { ...config, model: config.model || "MODEL_ID", vision: true };
    downloadFile(
      "writing-review-request.json",
      WritingLab.makeRequest(question, attempt, requestConfig),
    );
    message("已导出题目、题图、正文和批改提示词，请交给你选择的AI工具使用。");
  }),
);
byId("importAnalysis").addEventListener(
  "change",
  handle(async (event) => {
    try {
      await saveAttempt("saved");
      const result = await jsonFile(event.target, 4000000);
      await attachAnalysis(result, "外部结果", "");
      message("AI结果已校验并导入。");
    } finally {
      event.target.value = "";
    }
  }),
);
window.addEventListener("beforeunload", (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = "";
  }
});
async function initialize() {
  const kinds = new Map();
  for (const taskKinds of Object.values(WritingLab.KINDS))
    for (const pair of Object.entries(taskKinds)) kinds.set(...pair);
  byId("filterKind").innerHTML += [...kinds]
    .map(([key, label]) => `<option value="${key}">${label}</option>`)
    .join("");
  fillConfig(WritingLab.DEFAULT_CONFIG);
  try {
    const stored = localStorage.getItem(configKey);
    if (stored) fillConfig(JSON.parse(stored));
    workspace = await WritingStore.load();
    newQuestion();
  } catch (error) {
    message(error.message, true);
  }
}
initialize();
