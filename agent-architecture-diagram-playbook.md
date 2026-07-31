# Agent Architecture Diagram Playbook

Use this file as the handoff prompt for a person or agent that needs to create comprehensive architecture diagrams for the Eevee agent catalog. The goal is to produce diagrams that distinguish confirmed source-backed architecture from inferred architecture.

## Source Order

Gather evidence in this order before drawing:

1. Read the agent entry in `app/catalog/data.ts`.
2. If the agent maps to `soofi-xyz-team-kit`, read the matching files under:
   - `agents/<agent>.md`
   - `skills/<skill>/SKILL.md`
   - `skills/<skill>/rules/*.md`
   - `skills/<skill>/reference/PRD.md`
3. If the agent references another project pattern, such as M2D for `lucario`, read that project architecture before adding services not named in the catalog.
4. Separate explicit services from inferred services.
5. Mark confidence as `High`, `Medium`, `Low-Medium`, or `Low`.

## Diagram Standards

Create Mermaid diagrams. Use these conventions:

- Solid nodes and edges for source-backed components and flows.
- Dashed edges for inferred flows.
- Group AWS services inside an `AWS` subgraph when the agent has enough infrastructure detail.
- Group external systems, such as Asana, Interprose, Google, Quiq, Figma, and partners, outside the AWS subgraph.
- Add a short note after each diagram listing assumptions and missing source.
- Prefer one comprehensive diagram plus one sequence diagram for high-confidence runtime agents.
- For low-confidence agents, draw a capability or contract diagram instead of pretending there is a full AWS deployment design.

## Required Output Per Agent

For every agent, create:

1. A short purpose statement.
2. A source inventory.
3. An architecture confidence rating.
4. A list of explicit AWS components.
5. A list of inferred AWS components.
6. One Mermaid flowchart.
7. Optional Mermaid sequence diagram when there is an operator or event-driven runtime flow.
8. Open questions needed to finalize the architecture.

## Agent Diagram Plan

| Agent | What To Gather | What To Create | Confidence Guidance |
|---|---|---|---|
| `ash` | `build-ai-agents` skill, rules for runtime selection, Chat SDK state, AgentCore memory, deployment/test guidance | Lambda-first AI agent diagram: Asana/webhook or chat ingress, API Gateway, Lambda, Chat SDK handler, Bedrock, DynamoDB state, AgentCore Memory, Secrets Manager, LangSmith/telemetry | High |
| `ditto` | Agent source plus workflow orchestration references | Step Functions automation diagram: scheduler, state machine, Distributed Map, Lambdas, S3 artifacts, SSM/Secrets, CloudWatch/X-Ray | High |
| `meowth` | Agent source, spend-limit approval workflow references | Approval workflow diagram: scheduler, candidate map, Asana task token wait, DynamoDB ledger, Lambda apply step, aggregate results, CloudWatch/X-Ray | High |
| `regigigas` | Marketplace, deployer, bootstrap, account, and build PRDs | Multi-account marketplace diagram: producer artifacts, S3 registry, DynamoDB catalog, Lambda APIs, CloudFormation/StackSets, AWS Organizations, tenant accounts, cross-account IAM | High |
| `conkeldurr` | Product map, all platform PRDs it delegates to | Platform product map: Account, Bootstrap, Build, Marketplace, Puller, Deployer, Persist, Connect, Translate, Product, Rules, Lexicon; show control-plane and tenant-plane boundaries | High for map, Medium for per-product internals |
| `hoothoot` | Hoothoot docs plus reporting app requirements; Persist/Lexicon references if available | Reporting app diagram: Amplify or S3/CloudFront hosting, Cognito/SSO, scheduled refresh, Lambda or Step Functions, Persist reads, S3 report artifacts, CloudWatch | Medium-High |
| `klefki` | Secure file portal source and frontend/backend standards | File portal diagram: Cognito Managed Login, CloudFront, private S3 folders, API Gateway, Lambda/tRPC, DynamoDB grants, ACM/Route 53, admin flow | Medium-High |
| `abra` | `build-solver-services` rules: three-layer architecture, Glue job wiring, CDK infra, testing | Solver pipeline diagram: S3 inputs, Glue PySpark prep, collect bridge, OR-Tools solve, Spark output, S3 results, metrics/logging | Medium |
| `machamp` | `build-batch-workflows` rules and any service-specific batch references | Batch workflow decision diagram: Step Functions Distributed Map versus Glue PySpark, S3 inputs/outputs, Lambda metric emission, retry/idempotency | Medium |
| `metagross` | `build-frontend-backends` skill and repo layout standards | Fullstack monorepo diagram: Amplify frontend, API Gateway, Lambda/tRPC API, shared packages, CDK deployment | Medium |
| `delibird` | Catalog/report app skill and hosting rules | Static catalog diagram: registration CLI, report URL inventory, S3 or Amplify hosting, CloudFront, optional API/admin flow | Medium |
| `porygon` | `unify-metrics`, `atomic-data`, CloudWatch metric registration, Athena examples | Metrics pipeline diagram: source systems, atomic Parquet in S3, Glue/Step Functions processing, reconciliation in Athena, CloudWatch metrics, dashboard delivery | Medium |
| `noctowl` | Audit anomaly-analysis references and batch/AI-agent companion skills | Audit pipeline diagram: S3 ETL outputs, audit profile, anomaly detector, evidence records, optional Lambda chat operator, manual review output | Medium |
| `oranguru` | Runtime assembly rules and communication service references | Communication runtime diagram: audience input, template inventory, activity records, scoring/allocation, scheduled send outputs, optional Glue/Step Functions | Medium |
| `chatot` | `manage-communication-activity` rules, provider adapter docs, Quiq/email/SMS references | Communication activity lifecycle diagram: send file, provider API, delivery callbacks, response ingestion, Secrets Manager, S3 events/artifacts, activity closure | Medium |
| `xatu` | `select-communication-audience` and intake contract docs | Audience contract diagram: filters, eligibility boundaries, `input_s3_uri`, selected population artifact, downstream runtime handoff | Low-Medium |
| `wigglytuff` | Template management skill and Git-backed inventory rules | Template lifecycle diagram: source templates, metadata normalization, Git inventory, active/inactive states, runtime template selection handoff | Low-Medium |
| `kadabra` | SMS communication service builder plus `xatu`, `wigglytuff`, `chatot`, `oranguru` | Builder composition diagram: top-level SMS service builder delegates to audience, template, communication activity, and runtime assembly capabilities | Low-Medium |
| `lucario` | M2D project architecture, catalog entry for Pipeline Control Service, any document-processing runbooks | M2D operator diagram: Asana, Lambda agent, Chat SDK, Bedrock, DynamoDB state, Step Functions M2D pipeline, S3 input/output docs, approval gate, Interprose verification | Medium if M2D source is available; otherwise Low-Medium |
| `audino` | Frontend bug-fix skill, design/test references | Frontend regression workflow diagram: issue/design evidence, browser validation, code fix, Playwright tests, CI checks. Do not force AWS services unless deploy path is known | Low |
| `sylveon` | Figma-to-code skill and responsive design references | Design implementation workflow diagram: Figma source, component/page update, responsive breakpoints, design tests, deployment target if known | Low |
| `smeargle` | Responsive design test skill and Playwright test references | Test coverage diagram: mocked design specs, real browser tests, viewport matrix, CI reporting | Low |
| `castform` | GTM setup skill and frontend app source | Tracking implementation diagram: frontend app, GTM head/body snippets, CTA events, GA4/Google Ads/Search Console destinations | Low |
| `braviary` | Google marketing orchestration source and `castform` handoff | Google marketing stack diagram: GTM, GA4, Search Console, Google Ads linking, stakeholder access, QA handoff | Low |
| `arceus` | Agent router/meta-agent source if available | Meta-routing diagram: incoming request, classify intent, select specialist agent, delegate, synthesize response. Avoid AWS infra unless runtime source exists | Low |

## Lucario / M2D Diagram Template

Use this when the request specifically asks to model `lucario` using M2D project architecture.

```mermaid
flowchart TB
  Operator[Operator in Asana] --> Asana[Asana Task or Comment]
  Asana --> Lucario[AWS Lambda: lucario Agent]
  Lucario --> ChatSDK[Chat SDK Handler]
  ChatSDK --> Bedrock[Amazon Bedrock]
  ChatSDK --> DDB[DynamoDB: conversation and run state]
  ChatSDK --> SFN[Step Functions: M2D Pipeline]

  subgraph M2D["M2D Media-to-Document Pipeline"]
    Input[S3: input media and documents] --> Ingest[Document Ingestion]
    Ingest --> Extract[Extraction, OCR, and parsing]
    Extract --> Normalize[Normalize document records]
    Normalize --> Gate[Manual Approval Gate]
    Gate --> Deliver[Deliver or write back]
    Deliver --> Verify[Interprose Verification]
  end

  SFN --> Input
  SFN --> Ingest
  SFN --> Gate
  SFN --> Verify
  SFN --> Logs[CloudWatch Logs and Metrics]
  Lucario --> Recovery[Inspect status and replay failed runs]
  Recovery --> SFN
```

Open questions for `lucario`:

- What exact M2D ingestion triggers exist: direct S3 upload, SFTP, API call, or scheduled pickup?
- Which extraction service is used: custom parser, Textract, OCR library, vendor API, or a mix?
- Where are run manifests and document metadata persisted?
- What are the approval gate states and who approves them?
- What exact Interprose endpoint or workflow confirms delivery?

## Confidence Rules

Use `High` only when the source names both AWS services and the primary topology. Use `Medium` when AWS services are named but the topology must be assembled from multiple companion docs. Use `Low-Medium` when the source defines contracts and handoffs but not infrastructure. Use `Low` when the source is mostly workflow, frontend, or third-party configuration.

Never invent a service just because it is common. If `SQS`, `SNS`, `EventBridge`, `Textract`, `ECS`, `RDS`, or `Cognito` is not present in the source, list it under inferred or open questions.

## Final Deliverable Format

Produce a markdown report with this structure:

```markdown
# Eevee Agent Architecture Diagrams

## Summary

| Agent | Confidence | Diagram Type | Key AWS Components | Missing Inputs |
|---|---|---|---|---|

## Agent Diagrams

### <agent>

Purpose:

Sources:

Explicit AWS:

Inferred AWS:

Diagram:

\`\`\`mermaid
flowchart TB
\`\`\`

Open questions:
```
