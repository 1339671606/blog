import { spawnSync } from "node:child_process";
import { createReadStream } from "node:fs";
import { access, mkdir, mkdtemp, readFile, readdir, rename, rm, stat, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const svgDir = path.join(root, "assets", "mermaid-generated");
const stage = await mkdtemp(path.join(tmpdir(), "blog-mermaid-"));
const bundle = path.join(root, "node_modules", "mermaid", "dist", "mermaid.min.js");
const mime = { ".css": "text/css", ".js": "text/javascript", ".html": "text/html; charset=utf-8", ".woff2": "font/woff2" };

// Hugo produces the same page styles and diagram sources as the final build.
const server = createServer(async (req, res) => {
  try {
    const pathname = decodeURIComponent(new URL(req.url, "http://localhost").pathname);
    const file = path.resolve(stage, "." + pathname);
    if (!file.startsWith(stage + path.sep) || !(await stat(file)).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.setHeader("Content-Type", mime[path.extname(file)] || "application/octet-stream");
    createReadStream(file).on("error", () => res.destroy()).pipe(res);
  } catch {
    res.writeHead(404).end();
  }
});

async function launchBrowser() {
  const custom = process.env.MERMAID_CHROME_PATH;
  if (custom) return chromium.launch({ executablePath: custom });
  try {
    return await chromium.launch();
  } catch (error) {
    if (!error.message.includes("Executable doesn't exist")) throw error;
    // An installed Chrome is convenient for local Windows/macOS/Linux previews.
    try {
      return await chromium.launch({ channel: "chrome" });
    } catch (cause) {
      throw new Error("Install a browser with: npx playwright-core install chromium --only-shell, or set MERMAID_CHROME_PATH.", { cause });
    }
  }
}

let browser;
try {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  const origin = "http://127.0.0.1:" + server.address().port;
  const hugo = spawnSync("hugo", [
    ...process.argv.slice(2), "--environment", "mermaid-capture",
    "--baseURL", origin + "/", "--destination", stage,
  ], { cwd: root, stdio: "inherit" });
  if (hugo.error) throw hugo.error;
  if (hugo.status !== 0) throw new Error("Hugo diagram discovery failed.");

  const inputs = path.join(stage, "mermaid-inputs");
  const inputFiles = await readdir(inputs).catch(error => {
    if (error.code === "ENOENT") return [];
    throw error;
  });
  const sources = inputFiles.filter(name => /^[0-9a-f]{64}\.txt$/.test(name)).sort();
  if (sources.length) {
    await access(path.join(inputs, "harness.html"));
    browser = await launchBrowser();
    const page = await browser.newPage({ viewport: { width: 1440, height: 980 } });
    await page.route("**/*", route => {
      return new URL(route.request().url()).origin === origin ? route.continue() : route.abort();
    });
    await page.goto(origin + "/mermaid-inputs/harness.html", { waitUntil: "load" });
    await page.addScriptTag({ path: bundle });
    const config = await page.locator("#mermaid-config").evaluate(node => JSON.parse(node.textContent));
    await page.evaluate(() => document.fonts.ready.then(() => undefined));
    const rendered = new Map();
    for (const file of sources) {
      const source = await readFile(path.join(inputs, file), "utf8");
      const hash = file.slice(0, -4);
      for (const scheme of ["light", "dark"]) {
        const id = `mm-${hash}-${scheme}`;
        let svg;
        try {
          svg = await page.evaluate(args => window.renderBlogMermaid(args), { source, scheme, id, config });
        } catch (cause) {
          throw new Error(`Rendering ${file} (${scheme}) failed: ${source.split("\n").slice(0, 2).join(" ")}`, { cause });
        }
        if (typeof svg !== "string" || !svg.startsWith("<svg") || !svg.endsWith("</svg>")) {
          throw new Error("Renderer returned invalid SVG for " + file);
        }
        rendered.set(hash + "." + scheme + ".svg", svg + "\n");
      }
    }
    // Render all sources successfully before updating the local Hugo resources.
    await mkdir(svgDir, { recursive: true });
    for (const [file, svg] of rendered) {
      const target = path.join(svgDir, file);
      const previous = await readFile(target, "utf8").catch(error => {
        if (error.code === "ENOENT") return null;
        throw error;
      });
      if (previous === svg) continue;
      const pending = target + "." + process.pid + ".tmp";
      try {
        await writeFile(pending, svg);
        await rename(pending, target);
      } finally {
        await rm(pending, { force: true });
      }
    }
  }
  console.log(`Generated light and dark SVGs for ${sources.length} Mermaid diagrams.`);
} finally {
  try {
    await browser?.close();
  } finally {
    if (server.listening) await new Promise(resolve => server.close(resolve));
    await rm(stage, { recursive: true, force: true });
  }
}
