window.addEventListener("hashchange", () => {
  try {
    choose(decodeURIComponent(location.hash.slice(1)));
  } catch {}
});
let requested = "";
try {
  requested = decodeURIComponent(location.hash.slice(1));
} catch {}
if (requested && LIB.records.some((r) => r.id === requested))
  current = LIB.records.find((r) => r.id === requested);
render();

const embeddedPersonal = LIB.records.filter((record) => record.private);
let loadingPersonal = false;
async function loadPersonalRecords() {
  if (loadingPersonal) return;
  loadingPersonal = true;
  try {
    const workspace = await WritingStore.load();
    const questions = new Map(workspace.questions.map((question) => [question.id, question]));
    const records = new Map(
      [...LIB.records.filter((record) => !record.private), ...embeddedPersonal].map((record) => [
        record.id,
        record,
      ]),
    );
    for (const attempt of workspace.attempts) {
      const entry = WritingLab.toRecord(questions.get(attempt.questionId), attempt);
      records.set(entry.record.id, entry.record);
      Object.assign(LIB.images, entry.images);
    }
    LIB.records = [...records.values()];
    let target = "";
    try {
      target = decodeURIComponent(location.hash.slice(1));
    } catch {}
    if (target.startsWith("local-") && LIB.records.some((record) => record.id === target))
      choose(target);
    else list();
  } catch {
    $("personalStatus").textContent = "个人资料库未载入。可在“我的作文”页面导入备份。";
  } finally {
    loadingPersonal = false;
  }
}
window.addEventListener("focus", loadPersonalRecords);
loadPersonalRecords();
