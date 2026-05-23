// Tiny enhancements for the docs page: theme toggle + copy-to-clipboard on
// each code block.

const THEME_KEY = "emailnih.theme";
const theme = localStorage.getItem(THEME_KEY) || "auto";
applyTheme(theme);

function applyTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem(THEME_KEY, t);
  if (t === "auto") {
    document.documentElement.dataset.prefers =
      window.matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
  } else {
    delete document.documentElement.dataset.prefers;
  }
}

document.getElementById("theme-btn").addEventListener("click", () => {
  const cur = document.documentElement.dataset.theme || "auto";
  applyTheme(cur === "auto" ? "light" : cur === "light" ? "dark" : "auto");
});

window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
  if ((document.documentElement.dataset.theme || "auto") === "auto") applyTheme("auto");
});

// Smooth scroll for TOC and add copy buttons to code blocks.
document.querySelectorAll(".docs-toc a").forEach((a) => {
  a.addEventListener("click", (e) => {
    const id = a.getAttribute("href")?.slice(1);
    if (!id) return;
    const target = document.getElementById(id);
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: "smooth", block: "start" });
      history.replaceState(null, "", `#${id}`);
    }
  });
});

document.querySelectorAll("pre.code-block").forEach((pre) => {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "copy-code-btn";
  btn.textContent = "Copy";
  btn.addEventListener("click", async () => {
    const code = pre.querySelector("code")?.textContent || pre.textContent || "";
    try {
      await navigator.clipboard.writeText(code);
      btn.textContent = "Copied!";
      setTimeout(() => (btn.textContent = "Copy"), 1200);
    } catch {/* ignore */}
  });
  pre.appendChild(btn);
});
