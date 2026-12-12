const express = require("express");
const cors = require("cors");
const path = require("path");
const fs = require("fs");
const { createProxyMiddleware } = require("http-proxy-middleware");

const app = express();
const PORT = process.env.PORT || 3000;
const PAKS_DIR = path.join(__dirname, "paks");
const R2_PUBLIC_URL = (process.env.R2_PUBLIC_URL || "").replace(/\/+$/, "");
const UPSTREAM_URL = process.env.UPSTREAM_URL; // Optional: set in Render/Vercel to proxy another server

app.use(cors());

// 1. Status check — visiting https://proxy.dimes.lol confirms the server is live
app.get("/", (req, res) => {
  res.json({
    status: "online",
    domain: "proxy.dimes.lol",
    paksEndpoint: "/paks/<filename>",
    listEndpoint: "/list",
    r2Configured: Boolean(R2_PUBLIC_URL),
    proxyEnabled: Boolean(UPSTREAM_URL),
  });
});

// 2. Lists available files (from PAK_FILES env var if set, otherwise local /paks folder)
app.get("/list", (req, res) => {
  if (process.env.PAK_FILES) {
    const files = process.env.PAK_FILES.split(",")
      .map((f) => f.trim())
      .filter(Boolean);
    return res.json({ files });
  }
  if (!fs.existsSync(PAKS_DIR)) {
    return res.json({ files: [] });
  }
  const files = fs.readdirSync(PAKS_DIR).filter((f) => !f.startsWith("."));
  res.json({ files });
});

// 3. Redirect /paks/<filename> directly to Cloudflare R2 (bypasses Vercel's 4.5 MB limit)
app.get("/paks/:filename", (req, res) => {
  if (!R2_PUBLIC_URL) {
    return res.status(500).json({ error: "R2_PUBLIC_URL environment variable is not set." });
  }

  const filename = req.params.filename;

  // Prevent path traversal or malformed filenames
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return res.status(400).json({ error: "Invalid filename." });
  }

  const targetUrl = `${R2_PUBLIC_URL}/${encodeURIComponent(filename)}`;
  return res.redirect(302, targetUrl);
});

// 4. Reverse proxy — forwards https://proxy.dimes.lol/proxy/... to UPSTREAM_URL/...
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
    console.log(`proxy.dimes.lol server running on port ${PORT}`);
  });
}

module.exports = app;
