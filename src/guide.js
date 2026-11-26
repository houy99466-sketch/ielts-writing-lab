const guide = document.getElementById("firstUseGuide");
const guideKey = "ielts-writing-lab-guide-v1";

function rememberGuide() {
  try {
    localStorage.setItem(guideKey, "seen");
  } catch {
    // The guide remains available when browser storage is disabled.
  }
}

document.getElementById("openGuide").addEventListener("click", () => guide.showModal());
document.getElementById("closeGuide").addEventListener("click", () => guide.close());
guide.addEventListener("close", rememberGuide);

let firstVisit = true;
try {
  firstVisit = localStorage.getItem(guideKey) !== "seen";
} catch {
  firstVisit = true;
}
if (firstVisit || new URLSearchParams(location.search).get("guide") === "1") {
  guide.showModal();
}
