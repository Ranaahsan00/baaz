// A small website to test against: files that can be resumed, slow files,
// files behind a cookie, a page with links and pages with videos.
import { createHash } from "node:crypto";
import fs from "node:fs";
import http from "node:http";
import net from "node:net";
import path from "node:path";

const MB = 1024 * 1024;

/** The same bytes for the same name, whichever range is asked for. */
function bytes(name, from, to) {
  const out = Buffer.allocUnsafe(to - from);
  const seed = createHash("md5").update(name).digest();
  for (let i = from; i < to; i++) out[i - from] = seed[i & 15] ^ (i >>> 4) ^ (i >>> 12);
  return out;
}

export function contents(name, size) {
  return bytes(name, 0, size);
}

/** An FTP server with a single file in it. */
export function startFtp(name = "old-film.zip", size = 3 * MB) {
  const server = net.createServer((c) => {
    let from = 0;
    let data, caller, rest = "";
    const here = (p) => p.replace(/^\//, "") === `pub/${name}`;
    const orders = {
      USER: () => "331 Password?",
      PASS: () => "230 Come in",
      TYPE: () => "200 Fine",
      SIZE: (p) => (here(p) ? `213 ${size}` : "550 No such file"),
      REST: (n) => ((from = +n), "350 Go on"),
      EPSV: () => new Promise((ok) => {
        data = net.createServer().listen(0, "127.0.0.1", () => ok(`229 Entering Extended Passive Mode (|||${data.address().port}|)`));
        caller = new Promise((come) => data.once("connection", (s) => { data.close(); s.on("error", () => {}); come(s); }));
      }),
      RETR: async (p) => {
        if (!here(p)) return "550 No such file";
        c.write("150 Here it comes\r\n");
        const s = await caller;
        await new Promise((ok) => s.on("close", ok).end(bytes(name, from, size)));
        return "226 Done";
      },
    };
    c.on("error", () => {}).on("data", async (d) => {
      const lines = (rest + d).split("\r\n");
      rest = lines.pop();
      for (const line of lines) {
        const [verb, about] = line.split(/ (.*)/);
        const answer = (await orders[verb]?.(about ?? "")) ?? "500 What?";
        if (c.writable) c.write(`${answer}\r\n`);
      }
    });
    c.write("220 Ready\r\n");
  });
  return new Promise((ok) => server.listen(0, "127.0.0.1", () => ok({ url: `ftp://127.0.0.1:${server.address().port}/pub/${name}`, close: () => server.close() })));
}

export function startSite({ port = 0, folder = path.join(import.meta.dirname, "media"), ftp = "" } = {}) {
  const log = [];
  const used = new Set();
  const server = http.createServer(async (req, res) => {
    const u = new URL(req.url, "http://localhost");
    log.push({ method: req.method, path: u.pathname, range: req.headers.range, cookie: req.headers.cookie, referer: req.headers.referer });
    const html = (body, status = 200, headers = {}) =>
      res.writeHead(status, { "content-type": "text/html; charset=utf-8", ...headers }).end(`<!doctype html><title>Test site</title>${body}`);

    if (u.pathname === "/") {
      return html(
        `<h1>Test site</h1>
        <p><a id="zip" href="/files/archive.zip?mb=6">archive.zip</a> <a id="slow" href="/files/slow.iso?mb=24&kbps=3000">slow.iso</a>
        <a id="private" href="/private/report.pdf?mb=1">report.pdf</a> <a id="once" href="/once/ticket.zip">ticket.zip</a>
        <a id="page" href="/about">About</a> <a href="/files/photo.jpg?mb=1">photo.jpg</a></p>`,
        200, { "set-cookie": "session=let-me-in; Path=/" },
      );
    }
    if (u.pathname === "/about") return html(`<a href="/files/manual.pdf?mb=2">manual</a> <a href="/">back</a>${ftp && ` <a id="old" href="${ftp}">old film</a>`}`);
    if (u.pathname === "/video") return html(`<h1>Holiday film</h1><video id="v" src="/media/clip.mp4" width="640" height="360" controls muted></video>`);
    // Like most players: the page fetches the stream itself, the video only shows "blob:…".
    if (u.pathname === "/stream") {
      return html(`<h1>Evening news</h1><video id="v" width="640" height="360" controls muted></video><script>
        fetch("/media/master.m3u8").then((r) => r.text()).then(() => fetch("/media/clip.mp4")).then((r) => r.blob()).then((b) => { v.src = URL.createObjectURL(b); });
      </script>`);
    }
    if (u.pathname.startsWith("/media/")) return sendFile(req, res, path.join(folder, path.basename(u.pathname)));
    if (u.pathname.startsWith("/private/") && !/session=let-me-in/.test(req.headers.cookie ?? "")) return html("Please log in", 403);
    // Works a single time, like many "generate download" buttons.
    if (u.pathname.startsWith("/once/")) {
      if (used.has(u.pathname)) return html("This link was already used");
      used.add(u.pathname);
    }
    const m = /^\/(files|private|once)\/([^/]+)$/.exec(u.pathname);
    if (!m) return html("Not found", 404);
    const name = decodeURIComponent(m[2]);
    const size = Math.round((+u.searchParams.get("mb") || 1) * MB);
    const kbps = +u.searchParams.get("kbps") || 0;
    const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
    const from = r ? +r[1] : 0;
    const to = r && r[2] ? Math.min(+r[2] + 1, size) : size;
    if (from >= size) return res.writeHead(416, { "content-range": `bytes */${size}` }).end();
    res.writeHead(r ? 206 : 200, {
      "content-type": "application/octet-stream", "accept-ranges": "bytes", "content-length": to - from, etag: `"${name}-${size}"`,
      "content-disposition": `attachment; filename="${name}"`, ...(r && { "content-range": `bytes ${from}-${to - 1}/${size}` }),
    });
    if (req.method === "HEAD") return res.end();
    for (let at = from; at < to && !res.destroyed; ) {
      const end = Math.min(at + 65536, to);
      if (!res.write(bytes(name, at, end))) {
        await new Promise((ok) => {
          const go = () => { res.off("drain", go).off("close", go); ok(); };
          res.on("drain", go).on("close", go);
        });
      }
      if (kbps) await new Promise((ok) => setTimeout(ok, ((end - at) / 1024 / kbps) * 1000));
      at = end;
    }
    res.end();
  });
  return new Promise((ok) => server.listen(port, "127.0.0.1", () => ok({ url: `http://127.0.0.1:${server.address().port}`, log, close: () => server.close() })));
}

function sendFile(req, res, file) {
  if (!fs.existsSync(file)) return res.writeHead(404).end();
  const size = fs.statSync(file).size;
  const type = { ".m3u8": "application/vnd.apple.mpegurl", ".mp4": "video/mp4", ".ts": "video/mp2t" }[path.extname(file)] ?? "application/octet-stream";
  const r = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? "");
  const from = r ? +r[1] : 0;
  const to = r && r[2] ? +r[2] : size - 1;
  res.writeHead(r ? 206 : 200, { "content-type": type, "content-length": to - from + 1, "accept-ranges": "bytes", ...(r && { "content-range": `bytes ${from}-${to}/${size}` }) });
  fs.createReadStream(file, { start: from, end: to }).pipe(res);
}

if (process.argv[1]?.endsWith("site.mjs")) {
  const s = await startSite({ port: +process.argv[2] || 8099, folder: process.argv[3] });
  console.log(s.url);
}
