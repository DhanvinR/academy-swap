import http from "node:http";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { connect } from "./local-db.mjs";
const { rpc, auth } = await connect(
  process.env.EPHEMERAL_DATABASE === "1" ? undefined : "./.data",
);
const port = Number(process.env.PORT || 4189);
const prefix = "/academy-swap/";
const root = path.resolve("docs");
const mime = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript",
  ".css": "text/css",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".woff2": "font/woff2",
};
http
  .createServer(async (req, res) => {
    const json = (status, obj) => {
      res.writeHead(status, {
        "content-type": "application/json",
        "cache-control": "no-store",
      });
      res.end(JSON.stringify(obj));
    };
    const host = "127.0.0.1:" + port;
    if (req.headers.host !== host)
      return json(403, { message: "Local access only" });
    const pathname = new URL(req.url, "http://" + host).pathname;
    if (pathname === "/" || pathname === prefix.slice(0, -1)) {
      res.writeHead(302, { Location: prefix });
      res.end();
      return;
    }
    if (!pathname.startsWith(prefix)) return json(404, {});
    const file = pathname.slice(prefix.length) || "index.html";
    if (file === "connection.json") return json(200, { url: "local" });
    if (file === "api/board" || file === "api/auth") {
      if (
        req.method !== "POST" ||
        req.headers.origin !== "http://" + host ||
        !req.headers["content-type"]?.startsWith("application/json")
      )
        return json(403, {});
      try {
        let body = "";
        req.setEncoding("utf8");
        for await (const part of req) {
          body += part;
          if (body.length > 10000) return json(413, {});
        }
        const input = JSON.parse(body);
        if (file === "api/auth") return json(200, await auth(input));
        return json(200, await rpc(input.session_token, input.command));
      } catch (e) {
        return json(
          400,
          e.code === "P0001"
            ? { message: e.message, code: e.code }
            : { message: "Invalid request" },
        );
      }
    }
    try {
      const location = path.resolve(root, file);
      if (!location.startsWith(root + path.sep)) return json(404, {});
      const data = await readFile(location);
      res.writeHead(200, {
        "content-type":
          mime[path.extname(location)] || "application/octet-stream",
      });
      res.end(data);
    } catch {
      json(404, {});
    }
  })
  .listen(port, "127.0.0.1", () =>
    console.log("http://127.0.0.1:" + port + prefix),
  );
