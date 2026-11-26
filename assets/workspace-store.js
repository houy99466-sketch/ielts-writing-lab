(function (root) {
  "use strict";
  const databaseName = "ielts-writing-lab-workspace-v1";
  let database;
  function open() {
    if (database) return database;
    database = new Promise((resolve, reject) => {
      const request = indexedDB.open(databaseName, 1);
      request.onupgradeneeded = () => {
        request.result.createObjectStore("questions", { keyPath: "id" });
        request.result.createObjectStore("attempts", { keyPath: "id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () =>
        reject(new Error("无法打开浏览器资料库，请通过本地服务器访问，或使用终端入口。"));
      request.onblocked = () => reject(new Error("资料库被其他页面占用，请关闭旧页面后重试。"));
    });
    return database;
  }
  async function load() {
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["questions", "attempts"], "readonly");
      const questions = transaction.objectStore("questions").getAll();
      const attempts = transaction.objectStore("attempts").getAll();
      transaction.oncomplete = () =>
        resolve(
          WritingLab.validateWorkspace({
            format: WritingLab.FORMAT,
            questions: questions.result,
            attempts: attempts.result,
          }),
        );
      transaction.onerror = () => reject(new Error("读取资料库失败。"));
    });
  }
  async function savePair(question, attempt, expected) {
    WritingLab.validateQuestion(question);
    WritingLab.validateAttempt(attempt, question);
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["questions", "attempts"], "readwrite");
      let conflict = "";
      const oldQuestion = transaction.objectStore("questions").get(question.id);
      oldQuestion.onsuccess = () => {
        if (oldQuestion.result && oldQuestion.result.updatedAt !== expected.question) {
          conflict = "题目已在其他页面修改，请重新载入后再保存。";
          transaction.abort();
          return;
        }
        const oldAttempt = transaction.objectStore("attempts").get(attempt.id);
        oldAttempt.onsuccess = () => {
          if (oldAttempt.result && oldAttempt.result.updatedAt !== expected.attempt) {
            conflict = "作答已在其他页面修改，请重新载入后再保存。";
            transaction.abort();
            return;
          }
          if (oldAttempt.result?.analyses.length && oldAttempt.result.essay !== attempt.essay) {
            conflict = "已分析的原文需保留，请复制为新的作答后修改。";
            transaction.abort();
            return;
          }
          transaction.objectStore("questions").put(question);
          transaction.objectStore("attempts").put(attempt);
        };
      };
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(new Error(conflict || "保存失败，可能是浏览器存储空间不足。请先导出备份。"));
      transaction.onerror = () => {};
    });
  }
  function canonical(value) {
    if (Array.isArray(value)) return value.map(canonical);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.keys(value)
          .sort()
          .map((key) => [key, canonical(value[key])]),
      );
    return value;
  }
  async function merge(incoming) {
    WritingLab.validateWorkspace(incoming);
    const db = await open();
    return new Promise((resolve, reject) => {
      const transaction = db.transaction(["questions", "attempts"], "readwrite");
      let conflict = false;
      for (const store of ["questions", "attempts"]) {
        for (const entity of incoming[store]) {
          const request = transaction.objectStore(store).get(entity.id);
          request.onsuccess = () => {
            if (conflict) return;
            if (
              request.result &&
              JSON.stringify(canonical(request.result)) !== JSON.stringify(canonical(entity))
            ) {
              conflict = true;
              transaction.abort();
            } else if (!request.result) transaction.objectStore(store).put(entity);
          };
        }
      }
      transaction.oncomplete = () => resolve();
      transaction.onabort = () =>
        reject(
          new Error(
            conflict
              ? "同一ID的记录内容不同，未覆盖现有资料。请在终端整理版本后导入。"
              : "导入失败，现有资料未替换。",
          ),
        );
      transaction.onerror = () => {};
    });
  }
  root.WritingStore = { load, savePair, merge };
})(globalThis);
