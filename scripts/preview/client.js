// mermaid とリンクカードを描き、保存されたら本文だけ差し替える（スクロール位置と開いた details は保つ）
const diagrams = new Map(); // 図のソース → SVG。変わっていない図は描き直さない
let mermaidReady;
let count = 0;

function loadMermaid() {
  mermaidReady ??= new Promise((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "/_mermaid.js";
    s.onload = () => {
      // Zenn の埋め込みサーバーと同じ設定
      mermaid.initialize({
        startOnLoad: false,
        securityLevel: "strict",
        theme: "default",
        er: { useMaxWidth: true },
        flowchart: { useMaxWidth: true, htmlLabels: false },
        sequence: { useMaxWidth: true },
        class: { useMaxWidth: true },
        journey: { useMaxWidth: true },
      });
      resolve();
    };
    s.onerror = () => {
      mermaidReady = undefined;
      reject(new Error("mermaid を読み込めません。ネットワークを確認して再読み込みしてください"));
    };
    document.head.append(s);
  });
  return mermaidReady;
}

async function drawDiagrams(root) {
  const nodes = [...root.querySelectorAll(".local-mermaid")];
  const todo = [];
  for (const el of nodes) {
    const src = el.textContent;
    if (diagrams.has(src)) el.innerHTML = diagrams.get(src);
    else todo.push([el, src]);
  }
  for (const [el, src] of todo) {
    const id = `diagram-${count++}`;
    try {
      await loadMermaid();
      const { svg } = await mermaid.render(id, src);
      diagrams.set(src, svg);
      el.innerHTML = svg;
    } catch (e) {
      document.getElementById(`d${id}`)?.remove(); // mermaid が残すエラー表示
      el.classList.add("error");
      el.textContent = `mermaid エラー\n${e.message ?? e}\n\n${src}`;
    }
  }
}

function drawCards(root) {
  for (const el of root.querySelectorAll(".local-card")) {
    const query = `?url=${encodeURIComponent(el.getAttribute("href"))}`;
    fetch(`/_card${query}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(r)))
      .then((card) => {
        el.querySelector("b").textContent = card.title;
        el.querySelector("small").textContent = card.description;
        if (!card.image) return;
        const img = new Image();
        img.alt = "";
        img.onerror = () => img.remove();
        img.src = `/_card-image${query}`;
        el.append(img);
      })
      .catch(() => {}); // 取れなければ URL だけのカードのまま
  }
}

function draw() {
  const article = document.querySelector("article");
  if (!article) return;
  drawCards(article);
  return drawDiagrams(article);
}

let updating = Promise.resolve();
async function update() {
  const res = await fetch(location.pathname);
  if (!res.ok) return; // 書きかけで front matter が壊れているあいだは、前の表示のまま
  const next = new DOMParser().parseFromString(await res.text(), "text/html");
  const open = [...document.querySelectorAll("article details")].map((d) => d.open);
  next.querySelectorAll("article details").forEach((d, i) => (d.open = open[i] ?? false));
  // 図の高さが変わるあいだにずれないよう、描き終えてから位置を戻す
  const y = scrollY;
  document.title = next.title;
  document.querySelector("main").replaceWith(next.querySelector("main"));
  scrollTo(0, y);
  await draw();
  scrollTo(0, y);
}

draw();
const events = new EventSource("/_events");
events.onmessage = () => {
  updating = updating.then(update).catch(console.error);
};
