// 記事のローカルプレビュー。変換は Zenn と同じ zenn-markdown-html に任せ、
// 外部の埋め込みサーバーを使う mermaid とリンクカードだけを手元で描く
//   bun run dev            http://127.0.0.1:4000
//   PORT=5000 bun run dev  ポートを変える
import { existsSync, mkdirSync, readdirSync, watch } from "node:fs";
import { readFile, rename, writeFile } from "node:fs/promises";
import { join, resolve, sep } from "node:path";
import * as cheerio from "cheerio";
import matter from "gray-matter";
import markdownToHtml from "zenn-markdown-html";

const ROOT = resolve(import.meta.dir, "../..");
const ARTICLES = join(ROOT, "articles");
const IMAGES = join(ROOT, "images");
const CACHE = join(ROOT, ".cache");
// Zenn の埋め込みサーバーが使っている版に合わせる
const MERMAID_VERSION = "11.14.0";
const MERMAID_FILE = join(CACHE, `mermaid-${MERMAID_VERSION}.min.js`);
const USER_AGENT = "Mozilla/5.0 (compatible; local-markdown-preview)";

mkdirSync(join(CACHE, "cards"), { recursive: true });

const esc = (s: string) => Bun.escapeHTML(s);
const hash = (s: string) => new Bun.CryptoHasher("sha256").update(s).digest("hex").slice(0, 32);
const html = (body: string, status = 200) =>
  new Response(body, { status, headers: { "content-type": "text/html; charset=utf-8" } });

// 途中で切れたファイルを残さないよう、書き終えてから置き換える
async function save(path: string, data: string | Uint8Array) {
  const tmp = `${path}.${crypto.randomUUID()}.tmp`;
  await writeFile(tmp, data);
  await rename(tmp, path);
}

// 同じ取得が重なったら 1 回にまとめる
const inflight = new Map<string, Promise<unknown>>();
function once<T>(key: string, run: () => Promise<T>): Promise<T> {
  const running = inflight.get(key) as Promise<T> | undefined;
  if (running) return running;
  const p = run().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

// ---- mermaid ----

const ensureMermaid = () =>
  once("mermaid", async () => {
    if (existsSync(MERMAID_FILE)) return;
    console.log(`mermaid ${MERMAID_VERSION} をダウンロードしています（初回だけ）`);
    const res = await fetch(`https://unpkg.com/mermaid@${MERMAID_VERSION}/dist/mermaid.min.js`);
    if (!res.ok) throw new Error(`mermaid を取得できません: HTTP ${res.status}`);
    await save(MERMAID_FILE, await res.text());
    console.log("mermaid を保存しました");
  });

// ---- リンクカード ----

type Card = { title: string; description: string; image?: string };
// 記事に出てきた URL だけ取りに行く
const knownUrls = new Set<string>();

const loadCard = (url: string) =>
  once(`card:${url}`, async (): Promise<Card> => {
    const file = join(CACHE, "cards", `${hash(url)}.json`);
    if (existsSync(file)) return JSON.parse(await readFile(file, "utf8"));

    const res = await fetch(url, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(30_000) });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    if (!res.headers.get("content-type")?.includes("html")) throw new Error("HTML ではありません");
    // Shift_JIS などのページもあるので、文字コードの判定は cheerio に任せる
    const $ = cheerio.loadBuffer(Buffer.from(await res.arrayBuffer()));
    const meta = (name: string) => $(`meta[property="${name}"], meta[name="${name}"]`).first().attr("content")?.trim();
    const image = meta("og:image") ?? meta("twitter:image");
    const card: Card = {
      title: meta("og:title") || $("title").first().text().trim() || url,
      description: meta("og:description") ?? meta("description") ?? "",
      image: image && URL.canParse(image, res.url) ? new URL(image, res.url).href : undefined,
    };
    await save(file, JSON.stringify(card));
    return card;
  });

const loadCardImage = (url: string) =>
  once(`image:${url}`, async () => {
    const file = join(CACHE, "cards", `${hash(url)}.img`);
    if (existsSync(file)) return file;
    const { image } = await loadCard(url);
    if (!image) throw new Error("画像がありません");
    const res = await fetch(image, { headers: { "user-agent": USER_AGENT }, signal: AbortSignal.timeout(60_000) });
    if (!res.ok || !res.headers.get("content-type")?.startsWith("image/")) throw new Error("画像を取得できません");
    await save(file, new Uint8Array(await res.arrayBuffer()));
    return file;
  });

// ---- 記事 ----

async function readArticle(slug: string) {
  const { data, content } = matter(await readFile(join(ARTICLES, `${slug}.md`), "utf8"));
  return { title: String(data.title ?? slug), emoji: String(data.emoji ?? "📝"), published: data.published === true, content };
}

async function renderArticle(slug: string) {
  const article = await readArticle(slug);
  // 変換の最後にサニタイズが入るので、いったん目印を置いて、あとで差し替える
  const embeds: string[] = [];
  const mark = crypto.randomUUID().replaceAll("-", "");
  const put = (s: string) => `<span>${mark}:${embeds.push(s) - 1}:</span>`;
  const body = await markdownToHtml(article.content, {
    customEmbed: {
      mermaid: (src) => put(`<div class="local-mermaid">${esc(src)}</div>`),
      card: (url) => {
        if (!URL.canParse(url) || !/^https?:$/.test(new URL(url).protocol)) return "URLが不正です";
        knownUrls.add(url);
        return put(
          `<a class="local-card" href="${esc(url)}" target="_blank" rel="noopener noreferrer"><span class="local-card-text"><b>${esc(url)}</b><small></small><i>${esc(new URL(url).hostname)}</i></span></a>`,
        );
      },
    },
  });
  return {
    ...article,
    body: body.replace(new RegExp(`<span>${mark}:(\\d+):</span>`, "g"), (_, i) => embeds[Number(i)]!),
  };
}

const slugs = () => readdirSync(ARTICLES).filter((f) => f.endsWith(".md")).map((f) => f.slice(0, -3));

function page(title: string, content: string) {
  return html(`<!doctype html>
<html lang="ja" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)}</title>
<link rel="icon" href="data:,">
<link rel="stylesheet" href="/_zenn.css">
<link rel="stylesheet" href="/_preview.css">
</head>
<body><main>${content}</main><script src="/_client.js"></script></body>
</html>`);
}

async function indexPage() {
  const items = await Promise.all(slugs().map(async (slug) => ({ slug, ...(await readArticle(slug)) })));
  // 書きかけの記事を上に出す
  items.sort((a, b) => Number(a.published) - Number(b.published) || a.slug.localeCompare(b.slug));
  return page(
    "記事一覧",
    `<h1>記事一覧</h1><ul class="list">${items
      .map((a) => `<li><a href="/articles/${esc(a.slug)}">${esc(a.emoji)} ${esc(a.title)}</a>${a.published ? "" : " <small>下書き</small>"}</li>`)
      .join("")}</ul>`,
  );
}

async function articlePage(slug: string) {
  const a = await renderArticle(slug);
  return page(
    a.title,
    `<p><a href="/">← 記事一覧</a></p><header><div class="emoji">${esc(a.emoji)}</div><h1>${esc(a.title)}</h1></header><article class="znc">${a.body}</article>`,
  );
}

// ---- 保存したら画面に知らせる ----

const clients = new Set<ReadableStreamDefaultController<string>>();
const send = (message: string) => {
  for (const c of clients) {
    try {
      c.enqueue(message);
    } catch {
      clients.delete(c);
    }
  }
};
let timer: Timer | undefined;
for (const dir of [ARTICLES, IMAGES]) {
  if (!existsSync(dir)) continue;
  watch(dir, { recursive: true }, () => {
    clearTimeout(timer);
    timer = setTimeout(() => send("data: change\n\n"), 80);
  });
}
setInterval(() => send(": ping\n\n"), 5_000);

function events() {
  let self: ReadableStreamDefaultController<string>;
  const stream = new ReadableStream<string>({
    start(c) {
      self = c;
      clients.add(c);
      c.enqueue(": connected\n\n");
    },
    cancel() {
      clients.delete(self);
    },
  });
  return new Response(stream.pipeThrough(new TextEncoderStream()), {
    headers: { "content-type": "text/event-stream", "cache-control": "no-cache" },
  });
}

// ---- サーバー ----

const zennCssDir = join(ROOT, "node_modules/zenn-cli/dist/client/assets");
const zennCss = readdirSync(zennCssDir).find((f) => f.endsWith(".css"));
if (!zennCss) throw new Error("zenn-cli の CSS が見つかりません。bun install を実行してください");

const server = Bun.serve({
  hostname: "127.0.0.1",
  port: Number(process.env.PORT ?? 4000),
  // 遅い回線で mermaid やカードを待つあいだに切らない
  idleTimeout: 255,
  async fetch(req) {
    const url = new URL(req.url);
    const path = decodeURIComponent(url.pathname);
    if (path === "/") return indexPage();
    if (path === "/_zenn.css") return new Response(Bun.file(join(zennCssDir, zennCss)));
    if (path === "/_preview.css") return new Response(Bun.file(join(import.meta.dir, "preview.css")));
    if (path === "/_client.js") return new Response(Bun.file(join(import.meta.dir, "client.js")));
    if (path === "/_events") return events();
    if (path === "/_mermaid.js") {
      await ensureMermaid();
      return new Response(Bun.file(MERMAID_FILE), { headers: { "cache-control": "max-age=86400" } });
    }
    if (path === "/_card" || path === "/_card-image") {
      const target = url.searchParams.get("url") ?? "";
      if (!knownUrls.has(target)) return new Response("not found", { status: 404 });
      try {
        if (path === "/_card") return Response.json(await loadCard(target));
        const file = Bun.file(await loadCardImage(target));
        const head = await file.slice(0, 256).text();
        // 拡張子を付けずに保存しているので、判別が必要な SVG だけ型を付ける
        return new Response(file, { headers: { "content-type": /^\s*<(\?xml|svg)/.test(head) ? "image/svg+xml" : "image/*" } });
      } catch (e) {
        return new Response(String(e), { status: 502 });
      }
    }
    if (path.startsWith("/images/")) {
      const file = resolve(ROOT, `.${path}`);
      if (file.startsWith(IMAGES + sep) && (await Bun.file(file).exists())) return new Response(Bun.file(file));
    }
    const slug = path.match(/^\/articles\/([\w-]+)$/)?.[1];
    if (slug && existsSync(join(ARTICLES, `${slug}.md`))) return articlePage(slug);
    return new Response("not found", { status: 404 });
  },
  error(e) {
    console.error(e);
    return html(`<pre>${esc(String(e))}</pre>`, 500);
  },
});

console.log(`プレビュー: ${server.url}`);
ensureMermaid().catch((e) => console.error(`${e.message}（図を開いたときにもう一度試します）`));
