/**
 * Auto-render fenced diagram code blocks in markdown before Google Doc creation.
 *
 * Detects ```mermaid blocks, renders each to PNG via mermaid.ink **in parallel**, uploads to Google Drive,
 * and replaces the code block with ![title](directImageUrl) for inline embedding.
 *
 * Also strips "Diagram placeholder:" text descriptions that the LLM
 * sometimes writes instead of actual diagram syntax.
 */

import { renderDiagram, closeBrowser } from "@/lib/diagram-renderer";
import { uploadDiagramToDrive } from "@/lib/diagram-drive";

const DIAGRAM_LANGUAGES = new Set(["mermaid"]);

const FENCED_BLOCK_RE = /```(\w+)\s*\n([\s\S]*?)```/g;

const PLACEHOLDER_RE =
  /^(?:Diagram placeholder|Figure placeholder|Placeholder diagram)[:\s].+$/gim;

export type AutoRenderContext = {
  requesterEmail?: string;
  shareWithEmail?: string;
};

export type ImageDimensions = { width: number; height: number };

export type AutoRenderResult = {
  markdown: string;
  imageDimensions: Map<string, ImageDimensions>;
  /** Drive file IDs of staging images that can be deleted after doc insertion. */
  stagingFileIds: string[];
};

export async function autoRenderDiagramBlocks(
  markdown: string,
  ctx: AutoRenderContext,
): Promise<AutoRenderResult> {
  console.log(
    `[diagram-auto-render] processing bodyMarkdown (${markdown.length} chars)`,
  );

  // Pass 1: collect fenced diagram code blocks
  const blocks: Array<{
    fullMatch: string;
    language: string;
    syntax: string;
  }> = [];

  let match: RegExpExecArray | null;
  const re = new RegExp(FENCED_BLOCK_RE.source, FENCED_BLOCK_RE.flags);
  while ((match = re.exec(markdown)) !== null) {
    const language = match[1].toLowerCase();
    if (DIAGRAM_LANGUAGES.has(language)) {
      blocks.push({
        fullMatch: match[0],
        language,
        syntax: match[2].trim(),
      });
    }
  }

  // Count placeholder lines
  const placeholderMatches = markdown.match(PLACEHOLDER_RE);
  const placeholderCount = placeholderMatches ? placeholderMatches.length : 0;

  console.log(
    `[diagram-auto-render] found ${blocks.length} diagram code block(s), ${placeholderCount} placeholder line(s)`,
  );

  if (blocks.length === 0 && placeholderCount === 0) {
    const sample = markdown.slice(0, 500).replace(/\n/g, "\\n");
    console.log(`[diagram-auto-render] no diagram content found. First 500 chars: ${sample}`);
    return { markdown, imageDimensions: new Map(), stagingFileIds: [] };
  }

  // Render diagrams sequentially to avoid mermaid.ink rate-limiting
  const MAX_CONCURRENT = 1;
  const semaphore = { running: 0, queue: [] as (() => void)[] };
  function acquireSlot(): Promise<void> {
    if (semaphore.running < MAX_CONCURRENT) {
      semaphore.running++;
      return Promise.resolve();
    }
    return new Promise<void>((resolve) => {
      semaphore.queue.push(() => { semaphore.running++; resolve(); });
    });
  }
  function releaseSlot(): void {
    semaphore.running--;
    const next = semaphore.queue.shift();
    if (next) next();
  }

  const renderResults = await Promise.allSettled(
    blocks.map(async (block, idx) => {
      await acquireSlot();
      try {
        console.log(
          `[diagram-auto-render] rendering block ${idx + 1}/${blocks.length} (${block.language}, ${block.syntax.length} chars)`,
        );

        const rendered = await renderDiagram({
          syntax: block.syntax,
          diagramType: block.language,
        });

        if (!rendered.ok) {
          console.warn(
            `[diagram-auto-render] rendering FAILED for block ${idx + 1}: ${rendered.error}`,
          );
          return { block, replacement: `[Diagram could not be rendered: ${rendered.error}]` };
        }

        console.log(
          `[diagram-auto-render] block ${idx + 1} rendered OK (${rendered.imageBuffer.length} bytes), uploading to Drive…`,
        );

        const title = extractDiagramTitle(block.syntax, block.language, idx);
        const fileName = `${title.replace(/[^a-zA-Z0-9 _-]/g, "").slice(0, 80) || "diagram"}.png`;

        const uploaded = await uploadDiagramToDrive({
          imageBuffer: rendered.imageBuffer,
          fileName,
          mimeType: rendered.mimeType,
          requesterEmail: ctx.requesterEmail,
          shareWithEmail: ctx.shareWithEmail?.trim(),
        });

        if (!uploaded.ok) {
          console.warn(
            `[diagram-auto-render] Drive upload FAILED for block ${idx + 1}: ${uploaded.error}`,
          );
          return { block, replacement: `[Diagram rendered but upload failed: ${uploaded.error}]` };
        }

        console.log(
          `[diagram-auto-render] block ${idx + 1} uploaded: ${uploaded.directImageUrl}`,
        );
        return {
          block,
          replacement: `![${title}](${uploaded.directImageUrl})`,
          url: uploaded.directImageUrl,
          fileId: uploaded.fileId,
          dimensions: { width: rendered.width, height: rendered.height },
        };
      } finally {
        releaseSlot();
      }
    }),
  );

  let result = markdown;
  const imageDimensions = new Map<string, ImageDimensions>();
  const stagingFileIds: string[] = [];

  for (const settled of renderResults) {
    if (settled.status === "fulfilled") {
      const { block, replacement, url, fileId, dimensions } = settled.value;
      result = result.replace(block.fullMatch, replacement);
      if (url && dimensions && dimensions.width > 0) {
        imageDimensions.set(url, dimensions);
      }
      if (fileId) stagingFileIds.push(fileId);
    } else {
      console.warn(
        `[diagram-auto-render] unexpected rejection: ${settled.reason}`,
      );
    }
  }

  // Pass 2: strip text-based diagram placeholders
  result = result.replace(PLACEHOLDER_RE, "");

  // Clean up triple+ blank lines
  result = result.replace(/\n{3,}/g, "\n\n");

  // Close the shared Puppeteer browser after the batch
  await closeBrowser().catch(() => {});

  console.log(
    `[diagram-auto-render] done. ${renderResults.filter((r) => r.status === "fulfilled").length}/${blocks.length} diagrams processed`,
  );

  return { markdown: result, imageDimensions, stagingFileIds };
}

const DIRECTION_ONLY = new Set(["TB", "BT", "LR", "RL", "TD"]);

function extractDiagramTitle(syntax: string, _language: string, index: number): string {
  const titleMatch = syntax.match(/title\s*:\s*(.+)/i);
  if (titleMatch) return titleMatch[1].trim();

  const labelMatch = syntax.match(
    /^\s*(?:graph|flowchart|sequenceDiagram|classDiagram|erDiagram|C4Context|C4Container)\s+(.+)/m,
  );
  if (labelMatch) {
    const captured = labelMatch[1].trim();
    if (!DIRECTION_ONLY.has(captured)) return captured.slice(0, 60);
  }

  const firstLabel = syntax.match(/\[["']?([^\]"']+)/);
  if (firstLabel) return firstLabel[1].trim().slice(0, 60);

  return `diagram-${index + 1}`;
}
