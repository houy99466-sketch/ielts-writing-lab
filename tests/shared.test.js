"use strict";
const test = require("node:test");
const assert = require("node:assert/strict");
const lab = require("../assets/writing-lab.js");

function fixture() {
  const question = {
    id: "q-test",
    title: "Transport",
    task: "Task 1",
    kind: "chart",
    topic: "transport",
    promptText: "Describe the chart.",
    images: [],
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  };
  const attempt = {
    id: "a-test",
    questionId: question.id,
    essay: "The chart shows an increase.",
    status: "saved",
    analyses: [],
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
  };
  const analysis = {
    summary: "Test feedback",
    estimatedBand: 6,
    scores: [
      ["TA", 6, "Evidence"],
      ["CC", 6, "Evidence"],
      ["LR", 6, "Evidence"],
      ["GRA", 6, "Evidence"],
    ],
    evidenceLimitations: [],
    cards: [
      { original: attempt.essay, corrected: attempt.essay, level: "green", note: "Keep this." },
    ],
    revision: attempt.essay,
    upgrade: attempt.essay,
    scope: "No content change.",
    strengths: [["Clear", "Clear topic"]],
    expressions: [["Trend", "an increase", "A noun phrase"]],
    synonyms: [{ source: "increase", alternatives: ["rise"] }],
    topicPhrases: [],
    exercise: "Write a comparison.",
  };
  return { question, attempt, analysis };
}
test("text-only, image-only and combined questions retain exact essay text", () => {
  const { question, attempt } = fixture();
  for (const mode of ["text", "image", "both"]) {
    const q = structuredClone(question);
    if (mode !== "text") q.images = [{ id: "image-1", dataUrl: "data:image/png;base64,aGVsbG8=" }];
    if (mode === "image") q.promptText = "";
    const config = { ...lab.DEFAULT_CONFIG, model: "test-model", vision: true };
    const body = lab.makeRequest(q, attempt, config);
    const content = body.messages[1].content;
    const supplied = JSON.parse(Array.isArray(content) ? content[0].text : content);
    assert.equal(supplied.essay, attempt.essay);
    assert.equal(supplied.imageCount, q.images.length);
    if (q.images.length) assert.equal(content[1].image_url.url, q.images[0].dataUrl);
    assert.equal(Object.hasOwn(body, "temperature"), false);
  }
});
test("image input requires explicit model capability", () => {
  const { question, attempt } = fixture();
  question.images = [{ id: "image-1", dataUrl: "data:image/png;base64,aGVsbG8=" }];
  assert.throws(
    () => lab.makeRequest(question, attempt, { ...lab.DEFAULT_CONFIG, model: "text-only" }),
    /图片/,
  );
});
test("unknown config keys, credentials in URLs and broken image references are rejected", () => {
  assert.throws(() => lab.configFrom({ apiKey: "test-credential" }), /未知配置/);
  assert.throws(() => lab.validateEndpoint("https://example.com/completions?key=test"), /URL不能/);
  assert.throws(
    () => lab.validateEndpoint("https://user:password@example.com/completions"),
    /URL不能/,
  );
  assert.throws(() => lab.validateEndpoint("http://example.com/completions"), /HTTPS/);
  const { question, attempt } = fixture();
  attempt.questionId = "missing";
  assert.throws(
    () => lab.validateWorkspace({ format: lab.FORMAT, questions: [question], attempts: [attempt] }),
    /找不到/,
  );
});
test("AI references must occur verbatim and unknown scores do not become invented bands", () => {
  const { question, attempt, analysis } = fixture();
  analysis.cards[0].original = "A sentence the learner never wrote.";
  assert.throws(() => lab.validateAnalysis(analysis, attempt.essay, question.task), /原句/);
  analysis.cards = [];
  analysis.scores[0][1] = null;
  assert.throws(() => lab.validateAnalysis(analysis, attempt.essay, question.task), /总估分/);
  analysis.estimatedBand = null;
  assert.equal(lab.validateAnalysis(analysis, attempt.essay, question.task).estimatedBand, null);
});
test("response parsing rejects truncation and scrubs a returned session credential", () => {
  const { question, attempt, analysis } = fixture();
  analysis.summary = "Echoed test-credential";
  const response = {
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(analysis) } }],
  };
  const result = lab.parseResponse(response, attempt.essay, question.task, "test-credential");
  assert.equal(result.summary, "Echoed [redacted]");
  response.choices[0].finish_reason = "length";
  assert.throws(() => lab.parseResponse(response, attempt.essay, question.task), /截断/);
});
test("workspace export contains questions, attempts and results without model settings", () => {
  const { question, attempt, analysis } = fixture();
  attempt.analyses.push({
    id: "r-test",
    model: "test-model",
    endpointOrigin: "https://example.com",
    createdAt: "2026-01-01",
    result: analysis,
  });
  attempt.status = "analyzed";
  const workspace = lab.validateWorkspace({
    format: lab.FORMAT,
    questions: [question],
    attempts: [attempt],
  });
  const entry = lab.toRecord(question, attempt);
  assert.equal(entry.record.original, attempt.essay);
  assert.equal(entry.record.private, true);
  assert.equal(entry.record.scores[0][0], "TA");
  assert.equal(JSON.stringify(workspace).includes("apiKey"), false);
  assert.throws(
    () => lab.validateWorkspace({ ...workspace, apiKey: "test-credential" }),
    /未知字段/,
  );
});
