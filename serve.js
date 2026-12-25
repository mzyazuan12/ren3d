// A small static server for the demo page: node serve.js [port]
"use strict";
const fs = require("node:fs"); const http = require("node:http"); const path = require("node:path");
const port = Number(process.argv[2]) || 8123;
const TYPES = { ".html": "text/html", ".js": "text/javascript", ".json": "application/json", ".svg": "image/svg+xml", ".png": "image/png", ".ttf": "font/ttf" };
http.createServer((request, response) => {
  let name; try { name = decodeURIComponent(new URL(request.url, "http://localhost").pathname); } catch { name = "/"; }
  const file = path.join(__dirname, name.endsWith("/") ? `${name}index.html` : name);
  if (!file.startsWith(__dirname + path.sep)) { response.writeHead(403).end(); return; }
  fs.readFile(file, (error, data) => {
    if (error) { response.writeHead(404).end("Not found"); return; }
    response.writeHead(200, { "content-type": TYPES[path.extname(file)] || "application/octet-stream" }).end(data);
  });
}).listen(port, "127.0.0.1", () => console.log(`ren3d is at http://localhost:${port}`));
