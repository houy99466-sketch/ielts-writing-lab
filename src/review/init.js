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
