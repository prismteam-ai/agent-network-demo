import * as fs from "node:fs";
import * as path from "node:path";
import {
  parseServiceAccountJson,
  fetchGoogleAccessToken,
} from "../lib/google-service-account";

const DOC_ID = "1k0ef9OZP5BFoiaf5bw6H6M3B1qOrlEfSfvntBx5Z9wE";
const OUT_DIR = path.resolve(__dirname, "../public/catalog");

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

async function main() {
  loadDotEnvLocal();

  const credsJson = process.env.GOOGLE_CHAT_DOCS_IMPERSONATION_SERVICE_ACCOUNT_JSON;
  if (!credsJson) throw new Error("Missing GOOGLE_CHAT_DOCS_IMPERSONATION_SERVICE_ACCOUNT_JSON");
  const creds = parseServiceAccountJson(credsJson);
  if (!creds) throw new Error("Failed to parse service account JSON");

  const token = await fetchGoogleAccessToken({
    credentials: creds,
    scopes: ["https://www.googleapis.com/auth/documents.readonly"],
  });

  const res = await fetch(
    `https://docs.googleapis.com/v1/documents/${DOC_ID}`,
    { headers: { Authorization: `Bearer ${token}` } }
  );
  if (!res.ok) throw new Error(`Docs API: ${res.status} ${await res.text()}`);
  const doc = await res.json();

  const images: { objectId: string; uri: string }[] = [];
  const inlineObjects = doc.inlineObjects || {};
  for (const [objectId, obj] of Object.entries(inlineObjects) as [string, any][]) {
    const embedded = obj?.inlineObjectProperties?.embeddedObject;
    if (!embedded) continue;
    const uri = embedded.imageProperties?.contentUri || embedded.imageProperties?.sourceUri;
    if (uri) images.push({ objectId, uri });
  }

  console.log(`Found ${images.length} inline images in doc`);

  // Map images to figure names by order of appearance in the document
  const figureNames = [
    "sa-fig-6-1-a",
    "sa-fig-6-1-b",
    "sa-fig-6-1-c",
    "sa-fig-6-2-a",
    "sa-fig-6-2-b",
    "sa-fig-6-3-a",
    "sa-fig-6-4-a",
    "sa-fig-6-4-b",
    "sa-fig-6-4-c",
    "sa-fig-6-5-a",
  ];

  // Get image order from document body
  const orderedIds: string[] = [];
  function walk(elements: any[]) {
    if (!elements) return;
    for (const el of elements) {
      if (el.paragraph?.elements) {
        for (const pe of el.paragraph.elements) {
          if (pe.inlineObjectElement?.inlineObjectId) {
            orderedIds.push(pe.inlineObjectElement.inlineObjectId);
          }
        }
      }
      if (el.table?.tableRows) {
        for (const row of el.table.tableRows) {
          for (const cell of row.tableCells || []) {
            walk(cell.content || []);
          }
        }
      }
    }
  }
  walk(doc.body?.content || []);

  console.log(`Found ${orderedIds.length} images in document order`);

  for (let i = 0; i < orderedIds.length; i++) {
    const objectId = orderedIds[i];
    const imgInfo = images.find((img) => img.objectId === objectId);
    if (!imgInfo) {
      console.log(`  [${i}] No URI for ${objectId}, skipping`);
      continue;
    }
    const name = figureNames[i] || `sa-fig-unknown-${i}`;
    const outPath = path.join(OUT_DIR, `${name}.png`);

    console.log(`  Downloading [${i}] ${name} ...`);
    const imgRes = await fetch(imgInfo.uri, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!imgRes.ok) {
      console.log(`    FAILED: ${imgRes.status}`);
      continue;
    }
    const buf = Buffer.from(await imgRes.arrayBuffer());
    fs.writeFileSync(outPath, buf);
    console.log(`    Saved ${outPath} (${buf.length} bytes)`);
  }

  console.log("Done!");
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
