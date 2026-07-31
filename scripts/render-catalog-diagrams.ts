import * as fs from "fs";
import * as path from "path";
import { renderDiagram, closeBrowser } from "../lib/diagram-renderer";
import { ALL_AGENTS } from "../app/catalog/data";

const OUTPUT_DIR = path.join(process.cwd(), "public", "catalog");

const PILLAR_OVERVIEW_MERMAID = `flowchart TB
  subgraph BUILD ["BUILD / Agent School"]
    RegisterCatalog["Register and Catalog Agents"]
    ScaffoldApps["Scaffold Agent Applications"]
    ManageTemplates["Manage Prompt Templates"]
    ComposeNetworks["Compose Agent Networks"]
    EvalCertify["Evaluate and Certify Agents"]
    CurateKnowledge["Curate Knowledge Schemas"]
  end
  subgraph RUN ["RUN / Agent Core"]
    OrchestrateWF["Orchestrate Workflows"]
    RouteReqs["Route Requests"]
    ExecRuntime["Execute Runtime Agents"]
    EnforceBounds["Enforce Eligibility Boundaries"]
    DispatchMsg["Dispatch Messages"]
    SyncFiles["Synchronize Files"]
    OptimizeSol["Optimize Solutions"]
  end
  subgraph GOVERN ["GOVERN / Compliance"]
    EnforceSpend["Enforce Spend Policies"]
    UnifyMetrics["Unify Metrics and Audit"]
    ProtectAccess["Protect Secure Access"]
  end
  subgraph DATALAYER ["DATA LAYER / Trust Foundation"]
    CatalogReports["Catalog and Serve Reports"]
    NavigatePlatform["Navigate Platform Products"]
  end
  subgraph EVOLVE ["EVOLVE / Continuous Compounding"]
    DetectFix["Detect and Fix UI Regressions"]
    TranslateDesigns["Translate Designs to Code"]
    OrchMktg["Orchestrate Marketing Stack"]
  end
  subgraph INTEROP ["Interoperability"]
    ProtocolBridge["Protocol Bridge"]
    ExtRegistry["External Agent Registry"]
    FedOrch["Federated Orchestration"]
  end
  BUILD --> RUN
  RUN --> GOVERN
  GOVERN --> DATALAYER
  DATALAYER --> EVOLVE
  RUN --> INTEROP`;

async function main() {
  if (!fs.existsSync(OUTPUT_DIR)) {
    fs.mkdirSync(OUTPUT_DIR, { recursive: true });
  }

  const jobs: { id: string; mermaid: string }[] = [
    { id: "pillar-overview", mermaid: PILLAR_OVERVIEW_MERMAID },
    ...ALL_AGENTS.map((a) => ({ id: a.id, mermaid: a.mermaid })),
  ];

  let success = 0;
  let fail = 0;

  for (const job of jobs) {
    const outPath = path.join(OUTPUT_DIR, `${job.id}.png`);
    process.stdout.write(`Rendering ${job.id}… `);

    const result = await renderDiagram({ syntax: job.mermaid });
    if (result.ok) {
      fs.writeFileSync(outPath, result.imageBuffer);
      console.log(`OK (${result.width}x${result.height})`);
      success++;
    } else {
      console.log(`FAIL: ${result.error}`);
      fail++;
    }
  }

  await closeBrowser();
  console.log(`\nDone. ${success} rendered, ${fail} failed.`);
  if (fail > 0) process.exit(1);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
