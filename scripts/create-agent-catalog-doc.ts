/**
 * One-off script: create the Agent Catalog Google Doc from markdown.
 *
 * Usage:
 *   npx tsx scripts/create-agent-catalog-doc.ts
 */
import fs from "fs";
import path from "path";
import { createGoogleDocFromMarkdown } from "@/lib/create-google-doc";
import { autoRenderDiagramBlocks } from "@/lib/diagram-auto-render";
import { deleteDriveFiles } from "@/lib/diagram-drive";

function loadDotEnvLocal(): void {
  const p = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(p)) return;
  const txt = fs.readFileSync(p, "utf8");
  for (const line of txt.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (process.env[key] === undefined) process.env[key] = val;
  }
}

loadDotEnvLocal();

const MARKDOWN_PATH = "/tmp/agent-catalog-body.md";
const TITLE = "Agent Catalog — Soofi Platform";
const REQUESTER_EMAIL = "sean.hogan@elephant-labs.xyz";

async function main() {
  const raw = fs.readFileSync(MARKDOWN_PATH, "utf-8");
  console.log(`Read ${raw.length} chars from ${MARKDOWN_PATH}`);

  console.log("Auto-rendering Mermaid diagrams…");
  const { markdown, imageDimensions, stagingFileIds } = await autoRenderDiagramBlocks(raw, {
    requesterEmail: REQUESTER_EMAIL,
    shareWithEmail: REQUESTER_EMAIL,
  });
  console.log(`Rendered ${imageDimensions.size} diagram(s), ${stagingFileIds.length} staging file(s)`);

  console.log("Creating Google Doc…");
  const result = await createGoogleDocFromMarkdown({
    title: TITLE,
    markdown,
    documentKind: "other",
    requesterEmail: REQUESTER_EMAIL,
    shareWithEmail: REQUESTER_EMAIL,
    imageDimensions,
  });

  if (result.ok && stagingFileIds.length > 0) {
    console.log("Cleaning up staging files…");
    await deleteDriveFiles({ fileIds: stagingFileIds, requesterEmail: REQUESTER_EMAIL });
  }

  if (!result.ok) {
    console.error("Failed:", result.error);
    process.exit(1);
  }

  console.log("Doc URL:", result.url);
  if (result.parentFolderUrl) console.log("Folder:", result.parentFolderUrl);
  if (result.warning) console.log("Warning:", result.warning);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
