const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { createProxyMiddleware } = require("http-proxy-middleware");

const app = express();
const PORT = process.env.PORT || 3000;
const PAKS_DIR = path.join(__dirname, "paks");
const UPSTREAM_URL = process.env.UPSTREAM_URL; // Optional: set in Render to proxy another asset server

app.use(cors());

// 1. Status check — visiting https://dimes.lol confirms the server is live
app.get("/", (req, res) => {
  res.json({
    status: "online",
    domain: "dimes.lol",
    paksEndpoint: "/paks/<filename>",
    listEndpoint: "/list",
    proxyEnabled: Boolean(UPSTREAM_URL),
  });
});

// 2. Lists every file inside the /paks folder
app.get("/list", (req, res) => {
  if (!fs.existsSync(PAKS_DIR)) {
    return res.json({ files: [] });
  }
  const files = fs.readdirSync(PAKS_DIR).filter((f) => !f.startsWith("."));
  res.json({ files });
});

// 3. Serves Fortnite asset files (.pak, .sig, .ucas, .utoc) from /paks
app.use(
  "/paks",
  express.static(PAKS_DIR, {
    setHeaders: (res, filePath) => {
      if (/\.(pak|sig|ucas|utoc)$/i.test(filePath)) {
        res.setHeader("Content-Type", "application/octet-stream");
      }
      res.setHeader("Cache-Control", "public, max-age=3600");
    },
  })
);

// 4. Reverse proxy — forwards https://dimes.lol/proxy/... to UPSTREAM_URL/...
if (UPSTREAM_URL) {
  app.use(
    "/proxy",
    createProxyMiddleware({
      target: UPSTREAM_URL,
      changeOrigin: true,
    })
  );
}

if (require.main === module) {
  app.listen(PORT, "0.0.0.0", () => {
    console.log(`dimes.lol proxy server running on port ${PORT}`);
  });
}

module.exports = app;
