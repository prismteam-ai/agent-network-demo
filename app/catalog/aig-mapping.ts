export type FitLevel =
  | "Direct fit"
  | "Direct / partial fit"
  | "Partial fit"
  | "Partial fit / extension needed"
  | "Gap / new build likely";

export type AigMappingRow = {
  num: number;
  pillar: string;
  component: string;
  candidateAgents: string;
  fit: FitLevel;
};

export const AIG_MAPPING_INTRO = `This mapping connects AIG's required agentic platform architecture components to candidate agents and assets. The mapping is a first-pass architecture outline for proposal development.

**Important caveat:** the agent mappings are treated as *candidate mappings* until asset maturity, availability, deployability, licensing / IP posture, and fit to AIG requirements are confirmed. The final proposal should distinguish between assets that directly satisfy a requirement, assets that can be adapted, and requirements that require new build.`;

export const AIG_STRONGEST_FITS = [
  {
    agent: "Operate Marketplace",
    note: "Marketplace, tenant accounts, component register/release/rollback/list/subscribe operations. Strong fit for Agent Marketplace, registries, multi-tenant provisioning, release/rollback, and reusable component governance.",
  },
  {
    agent: "Assemble Messages",
    note: "Runtime assembler for audience, template, and activity capabilities. Strong pattern for orchestration and deterministic runtime composition.",
  },
  {
    agent: "Build SMS",
    note: "Top-level SMS communication service builder that composes multiple agents and owns the golden prompt. Strong pattern for agent network composition and orchestration.",
  },
  {
    agent: "Unify Metrics",
    note: "Metrics unification across vendors/data sources with lexicon-first, audit-friendly workflow. Strong fit for observability, audit support, lineage patterns, evaluation metrics, and feedback.",
  },
  {
    agent: "Select Audiences",
    note: "Audience-selection specialist with eligibility boundaries and runtime intake contracts. Strong fit for capability enforcement, policy boundaries, and data-access gating patterns.",
  },
  {
    agent: "Orchestrate Batches",
    note: "AWS batch workflows with strategy selection, cost gates, throttling, idempotency, staged test pipelines. Strong fit for AWS workflow execution, cost gates, reliability, and testing patterns.",
  },
  {
    agent: "Build Fullstack",
    note: "Fullstack frontend-backend monorepos with Amplify, tRPC, Lambda, and CDK. Strong fit for admin console, deployment scaffolding, and AWS application infrastructure.",
  },
  {
    agent: "Manage Templates",
    note: "Git-backed template inventory, CRUD, metadata normalization, sync workflows. Strong fit for Prompt Template Library and metadata governance.",
  },
];

export const AIG_GAPS = [
  "Training Engine",
  "Model Registry",
  "Memory Management Service",
  "Responsible AI Framework and Controls",
  "Challenger Agent",
  "Data Classification Engine",
  "Training Data Governance / Provenance",
  "Palantir Foundry / AIP interoperability",
  "Microsoft Copilot Studio interoperability",
  "Google Vertex AI interoperability",
  "formal MCP / A2A support",
  "full Certification Service if Operate Marketplace is only a release / marketplace operator today",
];

export const AIG_MAPPING_TABLE: AigMappingRow[] = [
  { num: 1, pillar: "BUILD / Agent School", component: "Birthing Engine", candidateAgents: "Navigate Platform; Operate Marketplace; Build Fullstack; Build Agents; Persist Graphs", fit: "Partial fit" },
  { num: 2, pillar: "BUILD / Agent School", component: "Framework Adapter Layer", candidateAgents: "Run Human Task Mgr Agents; Build Fullstack; Orchestrate Batches; Build Solvers; Build Agents; Apply Guidelines; Persist Graphs", fit: "Direct / partial fit" },
  { num: 3, pillar: "BUILD / Agent School", component: "Knowledge Service", candidateAgents: "Unify Metrics; Analyze Audits; Secure Files; Catalog Reports; Analyze Atomic Data; Persist Graphs", fit: "Direct / partial fit" },
  { num: 4, pillar: "BUILD / Agent School", component: "Training Engine", candidateAgents: "Analyze Audits; Unify Metrics; Analyze Atomic Data; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 5, pillar: "BUILD / Agent School", component: "Prompt Template Library", candidateAgents: "Manage Templates; Build SMS; Assemble Communications; Persist Graphs", fit: "Direct / partial fit" },
  { num: 6, pillar: "BUILD / Agent School", component: "Compliance Standards Library", candidateAgents: "Select Audiences; Analyze Audits; Unify Metrics; Curate Lexicon; Apply Guidelines; Persist Graphs", fit: "Partial fit" },
  { num: 7, pillar: "BUILD / Agent School", component: "Guardrail Engine", candidateAgents: "Select Audiences; Analyze Audits; Build SMS; Unify Metrics; Apply Guidelines; Persist Graphs", fit: "Partial fit" },
  { num: 8, pillar: "BUILD / Agent School", component: "Evaluation Framework", candidateAgents: "Analyze Audits; Unify Metrics; Orchestrate Batches; Test Designs; Fix UI; Analyze Atomic Data; Persist Graphs", fit: "Partial fit" },
  { num: 9, pillar: "BUILD / Agent School", component: "Certification Service", candidateAgents: "Operate Marketplace; Analyze Audits; Build Marketplace; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 10, pillar: "BUILD / Agent School", component: "Agent Registry", candidateAgents: "Operate Marketplace; Navigate Platform; Catalog Reports; Build Marketplace; Persist Graphs", fit: "Direct / partial fit" },
  { num: 11, pillar: "BUILD / Agent School", component: "AI Use Case / Capability Registry", candidateAgents: "Operate Marketplace; Navigate Platform; Manage Templates; Build Marketplace; Persist Graphs", fit: "Direct / partial fit" },
  { num: 12, pillar: "BUILD / Agent School", component: "Framework Registry", candidateAgents: "Operate Marketplace; Build Fullstack; Navigate Platform; Build Agents; Persist Graphs", fit: "Partial fit" },
  { num: 13, pillar: "BUILD / Agent School", component: "Skill / Pattern Library", candidateAgents: "Operate Marketplace; Navigate Platform; Manage Templates; Build SMS; Build Marketplace; Persist Graphs", fit: "Partial fit" },
  { num: 14, pillar: "BUILD / Agent School", component: "Orchestration Library", candidateAgents: "Assemble Messages; Build SMS; Orchestrate Batches; Sync Files; Approve Spend; Assemble Communications; Persist Graphs", fit: "Direct / partial fit" },
  { num: 15, pillar: "BUILD / Agent School", component: "Training Data Catalogue", candidateAgents: "Unify Metrics; Analyze Audits; Secure Files; Catalog Reports; Analyze Atomic Data; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 16, pillar: "BUILD / Agent School", component: "Risk Assessment Framework", candidateAgents: "Analyze Audits; Select Audiences; Unify Metrics; Apply Guidelines; Persist Graphs", fit: "Partial fit" },
  { num: 17, pillar: "BUILD / Agent School", component: "Partner Gateway", candidateAgents: "Send Messages; Operate Marketplace; Sync Files; Connect Flows; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 18, pillar: "BUILD / Agent School", component: "Agent Marketplace", candidateAgents: "Operate Marketplace; Navigate Platform; Build Marketplace; Persist Graphs", fit: "Direct fit" },
  { num: 19, pillar: "RUN / Agent Core", component: "Runtime Engine", candidateAgents: "Run Human Task Mgr Agents; Orchestrate Batches; Build Fullstack; Build Solvers; Sync Files; Approve Spend; Build Agents; Persist Graphs", fit: "Direct / partial fit" },
  { num: 20, pillar: "RUN / Agent Core", component: "Multi-Tenant Provisioning", candidateAgents: "Operate Marketplace; Secure Files; Manage Tenants; Bootstrap Tenants; Route Tenants; Persist Graphs", fit: "Direct / partial fit" },
  { num: 21, pillar: "RUN / Agent Core", component: "Orchestration Engine", candidateAgents: "Assemble Messages; Build SMS; Orchestrate Batches; Sync Files; Approve Spend; Assemble Communications; Persist Graphs", fit: "Direct / partial fit" },
  { num: 22, pillar: "RUN / Agent Core", component: "Agent Network Framework", candidateAgents: "Build SMS; Assemble Messages; Route Work; Assemble Communications; Persist Graphs", fit: "Direct / partial fit" },
  { num: 23, pillar: "RUN / Agent Core", component: "Capability Enforcement", candidateAgents: "Select Audiences; Assemble Messages; Operate Marketplace; Secure Files; Manage Tenants; Persist Graphs", fit: "Partial fit" },
  { num: 24, pillar: "RUN / Agent Core", component: "Memory Management Service", candidateAgents: "Run Human Task Mgr Agents; Build Agents; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 25, pillar: "RUN / Agent Core", component: "LLM Gateway", candidateAgents: "Run Human Task Mgr Agents; Analyze Audits; Build Agents; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 26, pillar: "RUN / Agent Core", component: "Model Registry", candidateAgents: "Run Human Task Mgr Agents; Operate Marketplace; Persist Graphs", fit: "Gap / new build likely" },
  { num: 27, pillar: "RUN / Agent Core", component: "Challenger Agent", candidateAgents: "Analyze Audits; Unify Metrics; Analyze Atomic Data; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 28, pillar: "RUN / Agent Core", component: "Human-in-the-Loop Service", candidateAgents: "Run Human Task Mgr Agents; Send Messages; Approve Spend; Analyze Audits; Manage SMS; Persist Graphs", fit: "Partial fit" },
  { num: 29, pillar: "RUN / Agent Core", component: "Immutable Audit Trail", candidateAgents: "Analyze Audits; Unify Metrics; Run Human Task Mgr Agents; Operate Marketplace; Sync Files; Approve Spend; Analyze Atomic Data; Persist Graphs", fit: "Direct / partial fit" },
  { num: 30, pillar: "RUN / Agent Core", component: "Observability Dashboard", candidateAgents: "Unify Metrics; Run Human Task Mgr Agents; Analyze Audits; Build Reports; Apply Guidelines; Persist Graphs", fit: "Direct / partial fit" },
  { num: 31, pillar: "RUN / Agent Core", component: "Adaptive Feedback Loop", candidateAgents: "Analyze Audits; Unify Metrics; Send Messages; Run Human Task Mgr Agents; Approve Spend; Manage SMS; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 32, pillar: "INTEROPERABILITY", component: "Protocol Bridge", candidateAgents: "Send Messages; Operate Marketplace; Sync Files; Navigate Platform; Connect Flows; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 33, pillar: "INTEROPERABILITY", component: "External Agent Registry", candidateAgents: "Operate Marketplace; Navigate Platform; Build Marketplace; Persist Graphs", fit: "Direct / partial fit" },
  { num: 34, pillar: "INTEROPERABILITY", component: "Federated Orchestration", candidateAgents: "Assemble Messages; Build SMS; Operate Marketplace; Route Work; Orchestrate Batches; Persist Graphs", fit: "Partial fit" },
  { num: 35, pillar: "GOVERN", component: "Data Access Layer", candidateAgents: "Select Audiences; Secure Files; Sync Files; Manage Tenants; Persist Graphs", fit: "Partial fit" },
  { num: 36, pillar: "GOVERN", component: "Data Classification Engine", candidateAgents: "Analyze Audits; Unify Metrics; Select Audiences; Analyze Atomic Data; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 37, pillar: "GOVERN", component: "LOB Data Isolation", candidateAgents: "Operate Marketplace; Secure Files; Select Audiences; Manage Tenants; Route Tenants; Persist Graphs", fit: "Partial fit" },
  { num: 38, pillar: "GOVERN", component: "Data Lineage Service", candidateAgents: "Analyze Audits; Unify Metrics; Operate Marketplace; Sync Files; Analyze Atomic Data; Persist Graphs", fit: "Partial fit" },
  { num: 39, pillar: "GOVERN", component: "KB Data Governance", candidateAgents: "Manage Templates; Unify Metrics; Analyze Audits; Secure Files; Catalog Reports; Analyze Atomic Data; Persist Graphs", fit: "Partial fit" },
  { num: 40, pillar: "GOVERN", component: "Training Data Governance", candidateAgents: "Analyze Audits; Unify Metrics; Secure Files; Analyze Atomic Data; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 41, pillar: "GOVERN", component: "Orchestration Registry", candidateAgents: "Operate Marketplace; Assemble Messages; Build SMS; Orchestrate Batches; Assemble Communications; Persist Graphs", fit: "Partial fit" },
  { num: 42, pillar: "GOVERN", component: "Responsible AI Framework and Controls", candidateAgents: "Analyze Audits; Run Human Task Mgr Agents; Unify Metrics; Apply Guidelines; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 43, pillar: "GOVERN", component: "IP Protection on Agents", candidateAgents: "Operate Marketplace; Secure Files; Build Marketplace; Manage Tenants; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 44, pillar: "DATA LAYER", component: "Data Access", candidateAgents: "Select Audiences; Secure Files; Sync Files; Manage Tenants; Persist Graphs", fit: "Partial fit" },
  { num: 45, pillar: "DATA LAYER", component: "Classification", candidateAgents: "Analyze Audits; Unify Metrics; Select Audiences; Analyze Atomic Data; Persist Graphs", fit: "Partial fit" },
  { num: 46, pillar: "DATA LAYER", component: "LOB Isolation", candidateAgents: "Operate Marketplace; Secure Files; Route Tenants; Manage Tenants; Persist Graphs", fit: "Partial fit" },
  { num: 47, pillar: "DATA LAYER", component: "Lineage", candidateAgents: "Analyze Audits; Unify Metrics; Sync Files; Analyze Atomic Data; Persist Graphs", fit: "Partial fit" },
  { num: 48, pillar: "DATA LAYER", component: "KB Governance", candidateAgents: "Manage Templates; Catalog Reports; Secure Files; Analyze Atomic Data; Persist Graphs", fit: "Partial fit" },
  { num: 49, pillar: "DATA LAYER", component: "Training Data Provenance", candidateAgents: "Analyze Audits; Unify Metrics; Analyze Atomic Data; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 50, pillar: "EVOLVE", component: "Skill Library", candidateAgents: "Operate Marketplace; Navigate Platform; Manage Templates; Build SMS; Build Marketplace; Persist Graphs", fit: "Partial fit" },
  { num: 51, pillar: "EVOLVE", component: "Orchestration Pattern Library", candidateAgents: "Assemble Messages; Build SMS; Orchestrate Batches; Sync Files; Approve Spend; Assemble Communications; Persist Graphs", fit: "Direct / partial fit" },
  { num: 52, pillar: "EVOLVE", component: "Certified Reusable Capability Components", candidateAgents: "Operate Marketplace; Navigate Platform; Build SMS; Assemble Messages; Build Marketplace; Persist Graphs", fit: "Partial fit" },
  { num: 53, pillar: "EVOLVE", component: "Human Correction to Training Queue", candidateAgents: "Analyze Audits; Unify Metrics; Send Messages; Run Human Task Mgr Agents; Approve Spend; Persist Graphs", fit: "Partial fit / extension needed" },
  { num: 54, pillar: "EVOLVE", component: "Re-Evaluation / Re-Certification Triggers", candidateAgents: "Analyze Audits; Unify Metrics; Run Human Task Mgr Agents; Operate Marketplace; Persist Graphs", fit: "Partial fit" },
  { num: 55, pillar: "EVOLVE", component: "LOB Onboarding Playbook", candidateAgents: "Navigate Platform; Operate Marketplace; Build Fullstack; Build Agents; Apply Guidelines; Persist Graphs", fit: "Partial fit" },
  { num: 56, pillar: "EVOLVE", component: "COE Self-Service / Repeatable Onboarding Model", candidateAgents: "Operate Marketplace; Navigate Platform; Build Fullstack; Catalog Reports; Build Agents; Persist Graphs", fit: "Partial fit" },
  { num: 57, pillar: "AWS Infrastructure Foundation", component: "Shared AWS Infrastructure", candidateAgents: "Operate Marketplace; Build Fullstack; Run Human Task Mgr Agents; Orchestrate Batches; Build Solvers; Secure Files; Build Reports; Sync Files; Approve Spend; Persist Graphs", fit: "Direct / partial fit" },
  { num: 58, pillar: "AWS Infrastructure Foundation", component: "AWS Service Consumption and Cost Attribution", candidateAgents: "Orchestrate Batches; Unify Metrics; Run Human Task Mgr Agents; Operate Marketplace; Approve Spend; Persist Graphs", fit: "Partial fit" },
  { num: 59, pillar: "AWS Infrastructure Foundation", component: "Serverless / Event-Driven Runtime Pattern", candidateAgents: "Run Human Task Mgr Agents; Orchestrate Batches; Build Fullstack; Build Solvers; Sync Files; Approve Spend; Build Reports; Persist Graphs", fit: "Direct / partial fit" },
  { num: 60, pillar: "AWS Infrastructure Foundation", component: "AWS Pricing Agreement Optimization", candidateAgents: "Orchestrate Batches; Operate Marketplace; Unify Metrics; Approve Spend; Persist Graphs", fit: "Partial fit" },
  { num: 61, pillar: "AWS Infrastructure Foundation", component: "Deployment / Runtime Environment for POC Agents", candidateAgents: "Build Fullstack; Run Human Task Mgr Agents; Orchestrate Batches; Build Solvers; Operate Marketplace; Secure Files; Build Reports; Persist Graphs", fit: "Direct / partial fit" },
  { num: 62, pillar: "Multi-Cloud / External Platform Connectivity", component: "Microsoft Azure / Copilot Studio Interoperability", candidateAgents: "Navigate Platform; Send Messages; Connect Flows; Persist Graphs", fit: "Gap / new build likely" },
  { num: 63, pillar: "Multi-Cloud / External Platform Connectivity", component: "Google Vertex AI Interoperability", candidateAgents: "Navigate Platform; Orchestrate Marketing; Connect Flows; Persist Graphs", fit: "Gap / new build likely" },
  { num: 64, pillar: "Multi-Cloud / External Platform Connectivity", component: "Palantir Foundry / AIP Interoperability", candidateAgents: "Navigate Platform; Operate Marketplace; Connect Flows; Persist Graphs", fit: "Gap / new build likely" },
  { num: 65, pillar: "Multi-Cloud / External Platform Connectivity", component: "MCP Support", candidateAgents: "Send Messages; Navigate Platform; Route Work; Connect Flows; Persist Graphs", fit: "Gap / new build likely" },
  { num: 66, pillar: "Multi-Cloud / External Platform Connectivity", component: "A2A Support", candidateAgents: "Send Messages; Operate Marketplace; Route Work; Build SMS; Persist Graphs", fit: "Gap / new build likely" },
  { num: 67, pillar: "Multi-Cloud / External Platform Connectivity", component: "REST Support", candidateAgents: "Send Messages; Run Human Task Mgr Agents; Build Fullstack; Secure Files; Operate Marketplace; Connect Flows; Persist Graphs", fit: "Partial fit" },
];
