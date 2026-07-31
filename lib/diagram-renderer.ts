/**
 * Renders Mermaid diagram syntax to PNG images.
 *
 * Strategy:
 * 1. Fetch SVG from mermaid.ink (reliable endpoint)
 * 2. Render SVG to PNG via headless Chrome (puppeteer-core) for full
 *    foreignObject / text support
 * 3. Fall back to mermaid.ink /img/ PNG endpoint if Chrome is unavailable
 *    (e.g. Vercel serverless)
 */

import type { Browser } from "puppeteer-core";

const MERMAID_INK_BASE_URL = "https://mermaid.ink";
const FETCH_TIMEOUT_MS = 30_000;
const MAX_RETRIES = 3;
const RETRY_DELAY_MS = 2_000;
const RENDER_SCALE = 2;

const CHROME_PATHS = [
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium-browser",
  "/usr/bin/chromium",
];

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export type RenderDiagramParams = {
  syntax: string;
  diagramType?: string;
  outputFormat?: "png" | "svg";
};

export type RenderDiagramResult =
  | { ok: true; imageBuffer: Buffer; mimeType: string; width: number; height: number }
  | { ok: false; error: string };

let sharedBrowser: Browser | null = null;
let browserInitPromise: Promise<Browser | null> | null = null;

async function getOrLaunchBrowser(): Promise<Browser | null> {
  if (sharedBrowser?.connected) return sharedBrowser;

  if (browserInitPromise) return browserInitPromise;

  browserInitPromise = (async () => {
    try {
      const fs = await import("fs");
      const puppeteer = await import("puppeteer-core");
      const executablePath = CHROME_PATHS.find((p) => fs.existsSync(p));
      if (!executablePath) return null;

      sharedBrowser = await puppeteer.default.launch({
        executablePath,
        headless: true,
        args: ["--no-sandbox", "--disable-setuid-sandbox"],
      });
      return sharedBrowser;
    } catch {
      return null;
    } finally {
      browserInitPromise = null;
    }
  })();

  return browserInitPromise;
}

/** Close the shared browser (call once at the end of a batch run). */
export async function closeBrowser(): Promise<void> {
  if (sharedBrowser?.connected) {
    await sharedBrowser.close();
    sharedBrowser = null;
  }
}

async function renderViaPuppeteer(svgContent: string): Promise<RenderDiagramResult> {
  const browser = await getOrLaunchBrowser();
  if (!browser) return { ok: false, error: "No Chrome found for SVG rendering." };

  const vbMatch = svgContent.match(/viewBox="(-?[\d.]+)\s+(-?[\d.]+)\s+([\d.]+)\s+([\d.]+)"/);
  const vbWidth = vbMatch ? parseFloat(vbMatch[3]) : 800;
  const vbHeight = vbMatch ? parseFloat(vbMatch[4]) : 600;

  const PAD = 20;
  const renderWidth = Math.ceil(vbWidth * RENDER_SCALE);
  const renderHeight = Math.ceil(vbHeight * RENDER_SCALE);

  const fixedSvg = svgContent
    .replace(/max-width:[^;"]+;?/g, "")
    .replace(/width="100%"/, `width="${renderWidth}"`)
    .replace(/height="[\d.]+%?"/, `height="${renderHeight}"`);

  const page = await browser.newPage();
  try {
    await page.setViewport({
      width: renderWidth + PAD * 2,
      height: renderHeight + PAD * 2,
      deviceScaleFactor: 1,
    });

    const html = `<!DOCTYPE html><html><body style="margin:0;padding:0;background:white;overflow:hidden"><div id="c" style="display:inline-block;padding:${PAD}px">${fixedSvg}</div></body></html>`;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    await page.setContent(html, { waitUntil: "networkidle0" as any });

    const dims = await page.evaluate(() => {
      const el = document.getElementById("c");
      if (!el) return { width: 400, height: 300 };
      const rect = el.getBoundingClientRect();
      return { width: Math.ceil(rect.width), height: Math.ceil(rect.height) };
    });

    const pngBuffer = Buffer.from(
      await page.screenshot({
        type: "png",
        clip: { x: 0, y: 0, width: dims.width, height: dims.height },
      }),
    );

    return {
      ok: true,
      imageBuffer: pngBuffer,
      mimeType: "image/png",
      width: dims.width,
      height: dims.height,
    };
  } finally {
    await page.close();
  }
}

async function renderViaMermaidInkPng(trimmed: string): Promise<RenderDiagramResult> {
  const encoded = Buffer.from(trimmed).toString("base64");
  const url = `${MERMAID_INK_BASE_URL}/img/${encoded}?scale=${RENDER_SCALE}`;
  let lastError = "";

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      const backoff = RETRY_DELAY_MS * attempt;
      await delay(backoff);
    }

    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (!res.ok) {
        lastError = `mermaid.ink returned ${res.status} ${res.statusText}`;
        if (attempt < MAX_RETRIES) continue;
        return { ok: false, error: lastError };
      }

      const arrayBuf = await res.arrayBuffer();
      if (arrayBuf.byteLength === 0) {
        return { ok: false, error: "mermaid.ink returned an empty response." };
      }

      const imageBuffer = Buffer.from(arrayBuf);
      const { width, height } = readPngDimensions(imageBuffer);
      return { ok: true, imageBuffer, mimeType: "image/png", width, height };
    } catch (err: unknown) {
      const isTimeout = err instanceof DOMException && err.name === "TimeoutError";
      const isAbort = err instanceof DOMException && err.name === "AbortError";
      if ((isTimeout || isAbort) && attempt < MAX_RETRIES) {
        lastError = "mermaid.ink request timed out — retrying.";
        continue;
      }
      lastError =
        isTimeout || isAbort
          ? "mermaid.ink request timed out."
          : `mermaid.ink request failed: ${err instanceof Error ? err.message : String(err)}`;
      return { ok: false, error: lastError };
    }
  }

  return { ok: false, error: lastError || "mermaid.ink rendering failed after retries." };
}

export async function renderDiagram(
  params: RenderDiagramParams,
): Promise<RenderDiagramResult> {
  const { syntax } = params;
  const trimmed = syntax.trim();
  if (!trimmed) {
    return { ok: false, error: "Diagram syntax is empty." };
  }

  // Strategy 1: SVG from mermaid.ink + Puppeteer rasterization (accurate text)
  const encoded = Buffer.from(trimmed).toString("base64");
  const svgUrl = `${MERMAID_INK_BASE_URL}/svg/${encoded}`;

  let svgContent: string | null = null;
  for (let attempt = 0; attempt <= 1; attempt++) {
    if (attempt > 0) await delay(RETRY_DELAY_MS);
    try {
      const res = await fetch(svgUrl, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });
      if (res.ok) {
        svgContent = await res.text();
        break;
      }
    } catch {
      /* retry or fall through */
    }
  }

  if (svgContent) {
    const puppeteerResult = await renderViaPuppeteer(svgContent);
    if (puppeteerResult.ok) return puppeteerResult;
  }

  // Strategy 2: Direct PNG from mermaid.ink (fallback when Chrome unavailable)
  return renderViaMermaidInkPng(trimmed);
}

function readPngDimensions(buf: Buffer): { width: number; height: number } {
  if (buf.length < 24 || buf[0] !== 0x89 || buf[1] !== 0x50) {
    return { width: 0, height: 0 };
  }
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}
