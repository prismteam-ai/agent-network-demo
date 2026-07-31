export type AgentType = "building" | "runtime" | "skill";

export type Agent = {
  id: string;
  name: string;
  originalName: string;
  formerCodename: string;
  type: AgentType;
  purpose: string;
  awsComponents: string[];
  mermaid: string;
};

export type Pillar = {
  id: string;
  name: string;
  tagline: string;
  agents: Agent[];
};

export const PILLARS: Pillar[] = [
  {
    id: "build",
    name: "BUILD / Agent School",
    tagline:
      "Design, scaffold, compose, and certify agents before they reach production.",
    agents: [
      {
        id: "operate-marketplace",
        name: "Operate Marketplace",
        originalName: "Agent Marketplace",
        formerCodename: "regigigas",
        type: "building",
        purpose:
          "Designs marketplace control plane for artifact registration and cross-account deployment.",
        awsComponents: [
          "Organizations",
          "CloudFormation",
          "StackSets",
          "Lambda",
          "DynamoDB",
          "S3",
          "Route 53",
          "CDK",
        ],
        mermaid: `flowchart TB
  subgraph AWS [AWS - Marketplace Account]
    APIGW[API Gateway] --> Register[Register Lambda]
    APIGW --> Release[Release Lambda]
    APIGW --> Rollback[Rollback Lambda]
    APIGW --> Subscribe[Subscribe Lambda]
    APIGW --> Unsubscribe[Unsubscribe Lambda]
    APIGW --> List[List Lambda]
    Register --> S3[S3 Artifact Store]
    Register --> DDB[DynamoDB Registry]
    Release --> DDB
    Release --> StackSets[CloudFormation StackSets]
    Rollback --> DDB
    Rollback --> StackSets
    Subscribe --> StackSets
    Unsubscribe --> StackSets
    DDB --> |component/version/subscription| S3
    Organizations[AWS Organizations] --> TenantA[Tenant Account A]
    Organizations --> TenantB[Tenant Account B]
    StackSets --> TenantA
    StackSets --> TenantB
  end
  Producer[Producer CDK Synth] --> |cdk.out artifact| APIGW
  subgraph Ecosystem [Ecosystem Products]
    AcctMgr[Account Manager] --> Route53[Route 53 DNS]
    Deployer[Product Deployer] --> |CloudFormation| TenantA
    Puller[Marketplace Puller] -.-> |reconcile desired state| StackSets
    Bootstrap[Bootstrap CLI] --> Deployer
  end`,
      },
      {
        id: "run-human-task-mgr-agents",
        name: "Run Human Task Mgr Agents",
        originalName: "Agent Runtime Scaffold",
        formerCodename: "ash",
        type: "building",
        purpose:
          "Designs Lambda-based human task management system agents using Bedrock, DynamoDB, memory, and telemetry.",
        awsComponents: ["Lambda", "Amazon Bedrock", "DynamoDB", "CDK"],
        mermaid: `flowchart TB
  HTM[Human Task Mgr Task or Comment] --> Webhook[HTM Webhook]
  subgraph AWS [AWS]
    Webhook --> Lambda[AWS Lambda]
    Lambda --> Adapter[Chat Adapter]
    Adapter --> ChatSDK[Chat SDK Handler]
    ChatSDK --> StateDB[DynamoDB: Chat SDK State]
    ChatSDK --> Bedrock[Amazon Bedrock via AI SDK]
    Bedrock --> ToolLoop[ToolLoopAgent]
    ToolLoop --> Tools[Agent Tools]
    ChatSDK --> Memory[AgentCore Memory]
    Lambda --> Secrets[Secrets Manager: HTM_PAT]
    Lambda --> CDK[CDK Infrastructure]
  end
  ToolLoop --> LangSmith[LangSmith Traces]
  Tools --> Response[Response to HTM]`,
      },
      {
        id: "build-fullstack",
        name: "Build Fullstack",
        originalName: "Application Infrastructure Service",
        formerCodename: "metagross",
        type: "building",
        purpose:
          "Designs monorepos with Amplify frontends, Lambda APIs, API Gateway, and CDK.",
        awsComponents: ["Amplify", "Lambda", "API Gateway", "CDK"],
        mermaid: `flowchart TB
  subgraph Monorepo [Turborepo Workspace]
    AppFE[apps/web] --> SharedPkg[packages/shared]
    AppAPI[apps/api] --> SharedPkg
  end
  subgraph AWS [AWS]
    Amplify[AWS Amplify Hosting] --> CF[CloudFront]
    APIGW[API Gateway HTTP API] --> Lambda[Lambda tRPC Router]
    Lambda --> Services[Backend Services]
    CDK[CDK Stack] --> Amplify
    CDK --> APIGW
    CDK --> Lambda
  end
  Browser[Browser] --> CF
  CF --> APIGW
  AppFE --> |build + deploy| Amplify
  AppAPI --> |bundle| Lambda`,
      },
      {
        id: "manage-templates",
        name: "Manage Templates",
        originalName: "Prompt Template Library",
        formerCodename: "wigglytuff",
        type: "building",
        purpose:
          "Maintains Git-backed template inventory, metadata sync, CRUD, and review workflows.",
        awsComponents: [],
        mermaid: `flowchart TB
  OpStore[Operational Store] --> Discover[Source Table Discovery]
  Discover --> Sync[Bootstrap or Recurring Sync]
  Sync --> Normalize[Metadata Normalization]
  Normalize --> GitRepo[Git Template Inventory]
  GitRepo --> PR[PR Review + Approval]
  PR --> Merge[Merge to Main]
  Merge --> Active[Active Templates]
  Active --> Runtime[Runtime Consumers: oranguru]
  HTM[HTM Proposals] --> |natural language intake| Review[Proposal + Legal Review]
  Review --> PR
  GitRepo --> |CRUD| Inactive[Inactive / Retired]`,
      },
      {
        id: "build-sms",
        name: "Build SMS",
        originalName: "Agent Network Composer",
        formerCodename: "kadabra",
        type: "building",
        purpose:
          "Defines and composes the SMS service agent network and golden rebuild prompt.",
        awsComponents: ["CDK"],
        mermaid: `flowchart TB
  Kadabra[SMS Service Builder] --> Golden[Golden Rebuild Prompt]
  Kadabra --> Boundary[Builder vs Runtime Boundary]
  subgraph Workers [Worker Agent Composition]
    Xatu[xatu: Audience Selection]
    Wigglytuff[wigglytuff: Template Management]
    Oranguru[oranguru: Runtime Assembly]
    Chatot[chatot: Provider Execution]
  end
  Boundary --> Workers
  Xatu --> |eligible cohort| Oranguru
  Wigglytuff --> |resolved templates| Oranguru
  Oranguru --> |send instructions| Chatot
  Chatot --> |delivery| Providers[SMS Provider APIs]
  Golden -.-> |rebuild from scratch| Workers
  CDK[CDK Infrastructure] -.-> Workers`,
      },
      {
        id: "test-designs",
        name: "Test Designs",
        originalName: "Quality Certification Engine",
        formerCodename: "smeargle",
        type: "building",
        purpose:
          "Writes responsive Playwright tests across breakpoints and device lanes.",
        awsComponents: [],
        mermaid: `flowchart TB
  Figma[Figma Design Reference] --> Smeargle[Quality Certification Engine]
  Smeargle --> Lane{Test Lane Decision}
  Lane --> |deterministic mocked| MockTests[test/design Specs]
  Lane --> |real device| RealTests[test/browser Specs]
  MockTests --> Breakpoints[Breakpoint Config Objects]
  Breakpoints --> Assertions[CSS + Layout Assertions]
  RealTests --> Devices[Device Profile Matrix]
  Devices --> BrowserStack[BrowserStack Device Farm]
  Assertions --> LocalCI[Local or CI Playwright]
  LocalCI --> Report[Pass / Fail Report]
  BrowserStack --> Report`,
      },
      {
        id: "analyze-audits",
        name: "Analyze Audits",
        originalName: "Compliance Audit Engine",
        formerCodename: "noctowl",
        type: "building",
        purpose:
          "Builds audit analyzers that produce anomaly records, evidence bundles, and review queues.",
        awsComponents: ["S3", "Lambda", "Step Functions", "Glue"],
        mermaid: `flowchart TB
  subgraph AWS [AWS]
    S3In[S3: ETL Output Datasets] --> Analyzer[Audit Analyzer Lambda/Glue]
    Profile[Versioned Audit Profile] --> Analyzer
    Analyzer --> DetRules[Deterministic Rules Engine]
    Analyzer --> AIExtract[AI Extraction via Bedrock]
    DetRules --> Anomalies[S3: anomalies.jsonl]
    AIExtract --> |cited facts + confidence| Anomalies
    Anomalies --> Summary[S3: run_summary.json]
    Anomalies --> ReviewCSV[S3: manual_review.csv]
    Anomalies --> Evidence[S3: evidence/]
    SFN[Step Functions] -.-> Analyzer
    SFN -.-> |idempotent reruns| S3In
  end
  Config[audit_profile + rule_config] --> Profile
  ReviewCSV --> Reviewer[Manual Reviewer Queue]`,
      },
      {
        id: "curate-lexicon",
        name: "Curate Lexicon",
        originalName: "Knowledge Schema Service",
        formerCodename: "unown",
        type: "building",
        purpose:
          "Maintains graph schema, labels, required fields, indexes, and lexicon changes.",
        awsComponents: ["Neptune"],
        mermaid: `flowchart TB
  Change[Schema Change Request] --> Unown[Knowledge Schema Service]
  Unown --> Decision{Vertex / Edge / Property?}
  Decision --> Vertex[New Vertex Label]
  Decision --> Edge[New Edge Relationship]
  Decision --> Property[Property or Index Addition]
  Vertex --> Immutability[Immutability Rules Check]
  Edge --> Immutability
  Property --> Immutability
  Immutability --> Validate[Validate lexicon.json Schema]
  Validate --> Tests[Schema + Index Tests]
  Tests --> Release[Release Metadata + Version]
  subgraph AWS [AWS]
    Release --> Neptune[Neptune Graph Store]
    Release --> S3[S3: Lexicon Artifacts]
    S3 --> SSM[SSM: /lexicon/* Discovery]
  end`,
      },
      {
        id: "integrate-ci-cd",
        name: "Integrate CI/CD",
        originalName: "Integrate CI/CD",
        formerCodename: "integrate-ci-cd",
        type: "skill",
        purpose:
          "Adds shared GitHub Actions pipelines for format, lint, test, build, and deploy.",
        awsComponents: ["AWS IAM (OIDC)"],
        mermaid: `flowchart TB
  PR[Pull Request] --> DevWF[DEV Workflow]
  Push[Push to main] --> ProdWF[PROD Workflow]
  DevWF --> Shared[Shared Reusable Workflows]
  ProdWF --> Shared
  Shared --> Justfile[Justfile Recipes]
  Justfile --> Format[format]
  Justfile --> Lint[lint]
  Justfile --> Test[test]
  Justfile --> Build[build]
  Justfile --> Deploy[deploy]
  Deploy -.-> AWS[AWS via OIDC]`,
      },
      {
        id: "apply-guidelines",
        name: "Apply Guidelines",
        originalName: "Apply Guidelines",
        formerCodename: "apply-engineering-guidelines",
        type: "skill",
        purpose:
          "Applies shared engineering standards for code, testing, observability, and CDK.",
        awsComponents: ["AWS CDK", "CloudWatch", "X-Ray"],
        mermaid: `flowchart LR
  Standards[Golden Path Standards] --> TS[TypeScript Services]
  Standards --> CDK[CDK Infrastructure]
  Standards --> Testing[Vitest and Pytest]
  Standards --> Observe[Powertools Observability]
  TS --> Service[New or Refactored Service]
  CDK --> Service
  Testing --> CI[GitHub Actions CI]
  Observe --> CW[CloudWatch and X-Ray]`,
      },
      {
        id: "build-artifacts",
        name: "Build Artifacts",
        originalName: "Build Artifacts",
        formerCodename: "build-build-service",
        type: "skill",
        purpose:
          "Builds artifact intake, validation, provenance, and publishing workflows.",
        awsComponents: ["CodeBuild", "AWS CDK"],
        mermaid: `flowchart TB
  Source[CDK Source Intake] --> CodeBuild[CodeBuild Synth]
  CodeBuild --> Validate[Validation Gate]
  Validate --> Assembly[CDK Cloud Assembly]
  Assembly --> Provenance[Artifact Provenance]
  Provenance --> Manifest[Build Manifest]
  Manifest --> Bundle[Marketplace Bundle]
  Bundle --> Register[Marketplace Registry]`,
      },
      {
        id: "build-lexicon",
        name: "Build Lexicon",
        originalName: "Build Lexicon",
        formerCodename: "build-lexicon-product",
        type: "skill",
        purpose:
          "Builds lexicon artifacts, ontology contracts, validation, and release metadata.",
        awsComponents: ["S3", "SSM Parameter Store"],
        mermaid: `flowchart TB
  Schema[Ontology Changes] --> Validate[Validation Gate]
  Validate --> Artifacts[Lexicon Artifacts]
  Artifacts --> S3[S3 Publication]
  Artifacts --> SSM[SSM Parameter Store]
  Artifacts --> Release[Release Metadata]
  Schema --> RuleData[Ruleset Data]
  Schema --> MetricDefs[Metric Definitions]
  Schema --> SourceMap[Source-System Mappings]
  S3 --> Browser[Schema Browser]`,
      },
      {
        id: "deploy-products",
        name: "Deploy Products",
        originalName: "Deploy Products",
        formerCodename: "build-product-deployer",
        type: "skill",
        purpose:
          "Builds product deployment flows, bundle contracts, and deployment callbacks.",
        awsComponents: ["CloudFormation", "Step Functions"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> DeployAPI[Deployer API]
  DeployAPI --> Intake[Bundle Intake]
  Intake --> CFN[CloudFormation Deploy]
  CFN --> Regional[Regional Orchestration]
  CFN --> Docker[Docker Image Handling]
  CFN --> Callback[Deployment Callbacks]
  DeployAPI --> Status[Status Inspection]
  DeployAPI -.-> StepFn[Step Functions]`,
      },
      {
        id: "build-marketplace",
        name: "Build Marketplace",
        originalName: "Build Marketplace",
        formerCodename: "build-saas-marketplace",
        type: "skill",
        purpose:
          "Builds marketplace registry, subscription, release, rollback, and deployment control.",
        awsComponents: ["CloudFormation StackSets", "DynamoDB", "S3"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> Catalog[Marketplace Catalog]
  Catalog --> Register[Component Registration]
  Register --> Bundle[Component Bundles]
  Bundle --> Release[Release and Rollback]
  Release --> Subscribe[Subscription Flow]
  Subscribe --> Webhook[Signed Webhooks]
  Subscribe --> Deploy[Deployment Trigger]
  Catalog -.-> Review[Review and Status]`,
      },
      {
        id: "build-agents",
        name: "Build Agents",
        originalName: "Build Agents",
        formerCodename: "build-ai-agents",
        type: "skill",
        purpose:
          "Builds Lambda-based AI agents with human task management system, Bedrock, memory, state, and telemetry.",
        awsComponents: ["Lambda", "Amazon Bedrock", "DynamoDB", "Secrets Manager", "AWS CDK"],
        mermaid: `flowchart TB
  HTM[HTM Webhooks] --> Lambda[AWS Lambda]
  Lambda --> ChatSDK[Chat SDK + HTM Adapter]
  ChatSDK --> Bedrock[Amazon Bedrock]
  ChatSDK --> DDB[DynamoDB Chat State]
  ChatSDK --> Memory[AgentCore Memory]
  Bedrock --> ToolLoop[ToolLoopAgent]
  ToolLoop --> Tools[Agent Tools]
  ToolLoop --> LangSmith[LangSmith Traces]
  Lambda --> Secrets[Secrets Manager]
  CDK[CDK Stack] --> Lambda`,
      },
      {
        id: "manage-channel-templates",
        name: "Manage Templates",
        originalName: "Manage Templates",
        formerCodename: "manage-channel-templates",
        type: "skill",
        purpose:
          "Maintains channel-template inventory, metadata, CRUD, and review workflows.",
        awsComponents: [],
        mermaid: `flowchart TB
  Intake[Template Intake] --> Validate[Schema Validation]
  Validate --> Inventory[Channel Template Inventory]
  Inventory --> CRUD[CRUD Operations]
  CRUD --> Metadata[Metadata Normalization]
  Metadata --> Review[Review Workflow]
  Review --> Active[Active Templates]
  Active --> Runtime[Runtime Consumers]`,
      },
      {
        id: "build-sms-communication-service",
        name: "Build SMS",
        originalName: "Build SMS",
        formerCodename: "build-sms-communication-service",
        type: "skill",
        purpose:
          "Builds SMS communication capabilities and related agent composition.",
        awsComponents: ["CDK"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> SMSAPI[SMS Service API]
  SMSAPI --> Compose[Agent Composition]
  Compose --> Audience[Audience Selection]
  Compose --> Templates[Template Resolution]
  Compose --> Dispatch[Dispatch Configuration]
  Dispatch --> Providers[Provider APIs]
  CDK[CDK Infrastructure] -.-> SMSAPI`,
      },
      {
        id: "build-frontends",
        name: "Build Frontends",
        originalName: "Build Frontends",
        formerCodename: "build-frontend-backends",
        type: "skill",
        purpose:
          "Builds frontend/backend apps with API, Lambda, CDK, and deployment patterns.",
        awsComponents: ["AWS Amplify", "API Gateway", "Lambda", "CloudFront", "AWS CDK"],
        mermaid: `flowchart TB
  subgraph Monorepo["Turborepo Monorepo"]
    WebApp[apps/web]
    AdminApp[apps/admin]
    APIApp[apps/api]
    SharedPkg[packages/api-client]
  end
  WebApp --> Amplify[AWS Amplify]
  AdminApp --> Amplify
  SharedPkg --> WebApp
  SharedPkg --> AdminApp
  APIApp --> APIGW[API Gateway]
  APIGW --> Lambda[Lambda tRPC Router]
  CDK[CDK Stack] --> Lambda
  CDK --> APIGW`,
      },
    ],
  },
  {
    id: "run",
    name: "RUN / Agent Core",
    tagline:
      "Execute, orchestrate, and dispatch agent workloads in production with governed runtime services.",
    agents: [
      {
        id: "assemble-messages",
        name: "Assemble Messages",
        originalName: "Orchestration Engine",
        formerCodename: "oranguru",
        type: "building",
        purpose:
          "Composes audience, template, and provider execution into deterministic communication runtimes.",
        awsComponents: ["AWS Glue", "Step Functions"],
        mermaid: `flowchart TB
  Xatu[xatu: Eligible Cohort] --> Intake[Runtime Intake Contract]
  Wigglytuff[wigglytuff: Template Inventory] --> Templates[Resolved Templates]
  Intake --> Oranguru[Orchestration Engine Runtime]
  Templates --> Oranguru
  subgraph Runtime [Runtime Assembly]
    Oranguru --> Generate[Candidate Generation]
    Generate --> Score[Scoring Engine]
    Score --> Allocate[Allocation Engine]
    Allocate --> Schedule[Scheduled Send Queue]
  end
  Schedule --> Chatot[chatot: Dispatch Gateway]
  Chatot --> Providers[Provider APIs]
  subgraph AWS [AWS]
    SFN[Step Functions] -.-> Runtime
    Glue[AWS Glue] -.-> |large-scale scoring| Score
  end
  Oranguru --> Validation[Rollout Validation Rules]`,
      },
      {
        id: "orchestrate-batches",
        name: "Orchestrate Batches",
        originalName: "Batch Execution Engine",
        formerCodename: "machamp",
        type: "building",
        purpose:
          "Structures batch and ETL workflows with cost gates, throttling, and staged verification.",
        awsComponents: ["Step Functions", "Distributed Map", "AWS Glue"],
        mermaid: `flowchart TB
  Sources[Source Systems] --> S3In[S3 Input Data]
  S3In --> CostGate{Cost Gate Check}
  CostGate --> |under ceiling| Shape{Execution Shape Decision}
  CostGate --> |over ceiling| Pause[WaitForApproval]
  Shape --> |per-item fan-out| SFN[Step Functions Distributed Map]
  Shape --> |large-scale ETL| Glue[AWS Glue PySpark]
  subgraph AWS [AWS]
    SFN --> Workers[Lambda Workers]
    Workers --> Validate[Small Sample Verification]
    Glue --> Validate
    Validate --> Scale[Full Volume Execution]
    Scale --> S3Out[S3 Output Data]
    Workers --> Metrics[CloudWatch Per-Worker Metrics]
  end
  S3Out --> Destinations[Destination Systems]
  Pause --> |approved| Shape`,
      },
      {
        id: "route-work",
        name: "Route Work",
        originalName: "Agent Routing Service",
        formerCodename: "arceus",
        type: "building",
        purpose:
          "Recommends which specialist agents and skills to invoke for a task.",
        awsComponents: [],
        mermaid: `flowchart LR
  User[User Request] --> Router[Agent Routing Service]
  Router --> ReadMD[Read README.md]
  Router --> ReadAgent[Read agents/*.md]
  Router --> ReadSkill[Read skills/*/SKILL.md]
  ReadMD --> Classify[Classify Intent]
  ReadAgent --> Classify
  ReadSkill --> Classify
  Classify --> Recommend[Routing Decision]
  Recommend --> Primary[Primary Agent + Rationale]
  Recommend --> Supporting[Supporting Skills]
  Recommend --> Hint[Invocation Hint]`,
      },
      {
        id: "process-rosters",
        name: "Process Rosters",
        originalName: "Document Processing Runtime",
        formerCodename: "claydol",
        type: "runtime",
        purpose:
          "Runs daily DSA roster matching and delivers settlement/POA workbooks by SFTP.",
        awsComponents: [
          "AWS Transfer Family",
          "Lambda",
          "S3",
          "Step Functions",
        ],
        mermaid: `flowchart TB
  Partner[DSA Partner] --> Upload[SFTP Client List Upload]
  subgraph AWS [AWS]
    Upload --> TransferFamily[AWS Transfer Family]
    TransferFamily --> S3In[S3: Inbound Rosters]
    S3In --> Pickup[Pickup Lambda]
    Pickup --> SFN[Step Functions: Daily Workflow]
    SFN --> Match[Debt Matching Engine]
    Match --> |matched debts| Generate[Document Generator]
    Generate --> Settlement[Settlement Offer Workbooks]
    Generate --> POA[POA Authorization Workbooks]
    Settlement --> S3Out[S3: Outbound Documents]
    POA --> S3Out
    S3Out --> Deliver[Delivery Lambda]
    Deliver --> TransferOut[AWS Transfer Family SFTP]
  end
  TransferOut --> Partner
  EventBridge[EventBridge Scheduler: Daily] --> SFN`,
      },
      {
        id: "manage-sms",
        name: "Manage SMS",
        originalName: "Conversational Runtime Agent",
        formerCodename: "jigglypuff-runtime",
        type: "runtime",
        purpose:
          "Helps users review, propose, revise, and retire SMS templates through human task management system.",
        awsComponents: [
          "Lambda",
          "Amazon Bedrock",
          "DynamoDB",
          "AgentCore Memory",
        ],
        mermaid: `flowchart TB
  User[Non-Technical User] --> HTM[HTM Task or Comment]
  HTM --> Webhook[HTM Webhook]
  subgraph AWS [AWS]
    Webhook --> Lambda[AWS Lambda]
    Lambda --> Adapter[Chat Adapter]
    Adapter --> ChatSDK[Chat SDK Handler]
    ChatSDK --> Bedrock[Amazon Bedrock]
    Bedrock --> Query[SMS History Query Tool]
    Bedrock --> Propose[Template Proposal Tool]
    Bedrock --> Revise[Revision Tool]
    Bedrock --> Retire[Retirement Tool]
    ChatSDK --> DDB[DynamoDB: Chat SDK State]
    ChatSDK --> Memory[AgentCore Memory]
  end
  Query --> Response[Conversational Response]
  Propose --> |approval workflow| OpsSignoff[Operations Sign-Off]
  Response --> HTM
  Lambda --> LangSmith[LangSmith Telemetry]`,
      },
      {
        id: "operate-pipelines",
        name: "Operate Pipelines",
        originalName: "Pipeline Control Service",
        formerCodename: "lucario",
        type: "runtime",
        purpose:
          "Controls document-processing pipeline runs, status checks, replays, approvals, and verification.",
        awsComponents: [
          "Lambda",
          "Amazon Bedrock",
          "Step Functions",
          "DynamoDB",
        ],
        mermaid: `flowchart TB
  Operator[Operator in HTM] --> HTM[HTM Task or Comment]
  HTM --> Webhook[HTM Webhook]
  subgraph AWS [AWS]
    Webhook --> Lambda[AWS Lambda: lucario Agent]
    Lambda --> Adapter[Chat Adapter]
    Adapter --> ChatSDK[Chat SDK Handler]
    ChatSDK --> Bedrock[Amazon Bedrock]
    ChatSDK --> DDB[DynamoDB: Conversation + Run State]
    ChatSDK --> SFN[Step Functions: M2D Pipeline]
    subgraph M2D [M2D Media-to-Document Pipeline]
      Input[S3: Input Media + Documents] --> Ingest[Document Ingestion]
      Ingest --> Extract[Extraction, OCR, and Parsing]
      Extract --> Normalize[Normalize Document Records]
      Normalize --> Gate[Manual Approval Gate]
      Gate --> Deliver[Deliver or Write Back]
    end
    SFN --> Input
    SFN --> Ingest
    SFN --> Gate
    Lambda --> Memory[AgentCore Memory]
    Lambda --> Recovery[Inspect Status + Replay Failed Runs]
    Recovery --> SFN
    SFN --> Logs[CloudWatch Logs and Metrics]
  end
  Deliver --> Interprose[Interprose Verification]
  Lambda --> LangSmith[LangSmith Telemetry]`,
      },
      {
        id: "operate-rules",
        name: "Operate Rules",
        originalName: "Rules Governance Agent",
        formerCodename: "pikachu",
        type: "runtime",
        purpose:
          "Lets operations change calling rules through human task management system with before/after evidence.",
        awsComponents: [
          "Lambda",
          "Amazon Bedrock",
          "DynamoDB",
          "AgentCore Memory",
        ],
        mermaid: `flowchart TB
  Ops[Operations Team] --> HTM[HTM Rule Change Request]
  HTM --> Webhook[HTM Webhook]
  subgraph AWS [AWS]
    Webhook --> Lambda[AWS Lambda: pikachu Agent]
    Lambda --> Adapter[Chat Adapter]
    Adapter --> ChatSDK[Chat SDK Handler]
    ChatSDK --> Bedrock[Amazon Bedrock]
    Bedrock --> Parse[Parse Rule Change Intent]
    Parse --> RulesEngine[Rules Engine]
    RulesEngine --> Before[Before: Sample Debt Results]
    RulesEngine --> After[After: Sample Debt Results]
    Before --> Evidence[Before vs After Evidence Package]
    After --> Evidence
    ChatSDK --> DDB[DynamoDB: Chat SDK State]
    ChatSDK --> Memory[AgentCore Memory]
  end
  Evidence --> Review[Rule Owner Review + Approve]
  Review --> |approved| Apply[Apply Rule Change]
  Lambda --> LangSmith[LangSmith Telemetry]`,
      },
      {
        id: "select-audiences",
        name: "Select Audiences",
        originalName: "Capability Enforcement Service",
        formerCodename: "xatu",
        type: "building",
        purpose:
          "Defines auditable eligibility filters and replayable audience handoff schemas.",
        awsComponents: ["S3"],
        mermaid: `flowchart LR
  Sources[Source Systems] --> Entrypoint[Audience Entrypoint]
  Entrypoint --> Filters[Eligibility Filters]
  Filters --> Suppress[Hard Suppression Rules]
  Suppress --> Enrich[Attach Identifiers + Evidence]
  Enrich --> Cohort[Eligible Cohort]
  Cohort --> S3[S3: input_s3_uri Handoff Artifact]
  S3 --> |replayable + auditable| Oranguru[oranguru: Orchestration Runtime]`,
      },
      {
        id: "send-messages",
        name: "Send Messages",
        originalName: "Dispatch Gateway",
        formerCodename: "chatot",
        type: "building",
        purpose:
          "Handles SMS/email dispatch, provider adapters, delivery tracking, and response ingestion.",
        awsComponents: [],
        mermaid: `flowchart TB
  Upstream[oranguru: Send Instructions] --> Chatot[Dispatch Gateway]
  Chatot --> Route{Routing Rules}
  Route --> SMS[SMS Provider Adapter]
  Route --> Email[Email Provider Adapter]
  SMS --> Carrier[Carrier API]
  Email --> EmailAPI[Email Service API]
  Carrier --> DeliveryEvt[Delivery Callback Events]
  EmailAPI --> DeliveryEvt
  DeliveryEvt --> Webhook[Webhook Ingestion]
  Webhook --> MapIDs[Map Provider IDs to Internal IDs]
  MapIDs --> Persist[S3: Delivery + Response Artifacts]
  Persist --> Closure[Activity Lifecycle Closure]
  Chatot --> Secrets[Secrets Manager: Provider Creds]
  Chatot --> Idempotent[Idempotent Send + Retry Logic]`,
      },
      {
        id: "sync-files",
        name: "Sync Files",
        originalName: "File Synchronization Service",
        formerCodename: "ditto",
        type: "building",
        purpose:
          "Implements scheduled S3-to-external-destination file sync workflows.",
        awsComponents: [
          "EventBridge Scheduler",
          "Step Functions",
          "Lambda",
          "S3",
          "SSM",
          "Secrets Manager",
          "CDK",
        ],
        mermaid: `flowchart TB
  subgraph AWS [AWS]
    Scheduler[EventBridge Scheduler] --> |StartExecution| SFN[Step Functions State Machine]
    SFN --> Plan[Plan Lambda]
    Plan --> SSM[SSM: Config Parameters]
    Plan --> Secrets[Secrets Manager: Credentials]
    Plan --> S3List[S3: List Source Files]
    Plan --> Manifest[S3: Previous Manifest]
    Plan --> ChangeSet[S3: change_set.json]
    Plan --> CostGate{Cost Gate Check}
    CostGate --> |under ceiling| DistMap[Distributed Map]
    CostGate --> |over ceiling| Wait[WaitForApproval Token]
    DistMap --> Worker[Sync Worker Lambda]
    Worker --> S3Read[S3 GetObject]
    Worker --> Metrics[CloudWatch Per-File Metrics]
    DistMap --> Aggregate[Aggregate Lambda]
    Aggregate --> NewManifest[S3: manifest.json Atomic Update]
    Aggregate --> LastRun[S3: last-run.json Summary]
    SFN --> XRay[X-Ray Tracing]
  end
  S3Read --> Adapter[Provider Adapter Interface]
  Adapter --> Citrix[Citrix Endpoint Management API]
  Adapter -.-> SFTP[Generic SFTP]
  Adapter -.-> ShareFile[Citrix ShareFile]`,
      },
      {
        id: "build-solvers",
        name: "Build Solvers",
        originalName: "Optimization Engine",
        formerCodename: "abra",
        type: "building",
        purpose:
          "Designs optimization services using Glue, PySpark, OR-Tools, and CDK.",
        awsComponents: ["AWS Glue", "CDK"],
        mermaid: `flowchart TB
  Raw[Raw Data Sources] --> S3In[S3: Input Datasets]
  subgraph AWS [AWS]
    subgraph DataPrep [Layer 1: Data Preparation]
      S3In --> Glue[AWS Glue PySpark Job]
      Glue --> Reduce[Reduce Candidate Set]
    end
    subgraph Solver [Layer 2: Solver Core]
      Reduce --> Bridge[Collect Bridge: Spark to Memory]
      Bridge --> ORTools[OR-Tools Solver]
      ORTools --> Solution[Optimized Solution]
    end
    subgraph Output [Layer 3: Output]
      Solution --> SparkOut[Spark Output Writer]
      SparkOut --> S3Out[S3: Results + Metrics]
    end
  end
  S3Out --> Verify[Verification + Unit Tests]
  Verify --> Downstream[Downstream Consumers]
  CDK[CDK Infrastructure] --> Glue`,
      },
      {
        id: "manage-activity",
        name: "Manage Activity",
        originalName: "Manage Activity",
        formerCodename: "manage-communication-activity",
        type: "skill",
        purpose:
          "Handles communication lifecycle events, routing, delivery, and responses.",
        awsComponents: ["Lambda", "EventBridge"],
        mermaid: `flowchart TB
  Runtime[Orchestration Engine] --> Chatot[Dispatch Gateway]
  Chatot --> Config[Provider Configuration]
  Config --> Route[Contact Routing]
  Route --> Send[Send Payload]
  Send --> Provider[Provider API]
  Provider --> Delivery[Delivery Events]
  Delivery --> Ingest[Response Ingestion]
  Ingest --> Close[Activity Closure]`,
      },
      {
        id: "build-rules",
        name: "Build Rules",
        originalName: "Build Rules",
        formerCodename: "build-rules-product",
        type: "skill",
        purpose:
          "Builds rules products with graph-read contracts, workflows, outputs, and metrics.",
        awsComponents: ["S3", "Step Functions", "CloudWatch", "AWS Glue"],
        mermaid: `flowchart TB
  Input[Workflow Input] --> Prep[Glue Prep Job]
  Prep --> PersistRead[Persist Graph Read]
  PersistRead --> Rules[Rule Evaluation]
  Rules --> Output[Callable Population]
  Output --> S3[S3 Output Artifacts]
  Rules --> Audit[Audit Reports]
  Rules --> Metrics[CloudWatch Metrics]
  Prep -.-> StepFn[Step Functions]`,
      },
      {
        id: "build-products",
        name: "Build Products",
        originalName: "Build Products",
        formerCodename: "build-product-service",
        type: "skill",
        purpose:
          "Builds product flow, invocation, webhook, report, SMS, and email contracts.",
        awsComponents: ["Lambda", "API Gateway"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> ProductAPI[Product API]
  ProductAPI --> Schema[Product Schemas]
  ProductAPI --> FlowTpl[Flow Templates]
  FlowTpl --> Invoke[Flow Invocations]
  Invoke --> Waterfall[Waterfalls]
  ProductAPI --> Reports[Reports]
  ProductAPI --> SMS[SMS Contracts]
  ProductAPI --> Webhook[Webhook Events]`,
      },
      {
        id: "route-tenants",
        name: "Route Tenants",
        originalName: "Route Tenants",
        formerCodename: "build-tenant-domain-router",
        type: "skill",
        purpose:
          "Builds tenant DNS, subdomain, certificate, and base-path routing.",
        awsComponents: ["Route 53", "ACM", "API Gateway", "SSM Parameter Store", "Lambda"],
        mermaid: `flowchart TB
  subgraph MKT["Marketplace Account"]
    ParentZone[Route 53 Parent Zone]
    DelegationLambda[NS Delegation Lambda]
    DomainAPI[Domain API Endpoints]
  end
  subgraph Tenant["Tenant Account"]
    ChildZone[Route 53 Child Zone]
    ACM[ACM Certificate]
    APIGW[API Gateway Custom Domain]
    SSM[SSM Parameters]
  end
  DomainAPI --> DelegationLambda
  DelegationLambda --> ParentZone
  ParentZone -->|NS Delegation| ChildZone
  ACM --> APIGW
  APIGW --> SSM
  SSM --> Consumers[Consuming Products]`,
      },
      {
        id: "manage-tenants",
        name: "Manage Tenants",
        originalName: "Manage Tenants",
        formerCodename: "build-tenant-account-manager",
        type: "skill",
        purpose:
          "Builds tenant account activation, bootstrap, keys, and account lifecycle workflows.",
        awsComponents: ["AWS Organizations", "Route 53"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> AccountAPI[Account API]
  AccountAPI --> Identity[Customer Identity]
  AccountAPI --> Keys[API Key Management]
  AccountAPI --> Provision[AWS Account Provisioning]
  Provision -.-> Orgs[AWS Organizations]
  AccountAPI --> DNS[DNS Configuration]
  AccountAPI --> Bootstrap[Bootstrap Manifest]
  Bootstrap --> Deployer[Deployer Handoff]`,
      },
      {
        id: "bootstrap-tenants",
        name: "Bootstrap Tenants",
        originalName: "Bootstrap Tenants",
        formerCodename: "build-bootstrap-cli",
        type: "skill",
        purpose:
          "Builds CLI-driven bootstrap, installation, health-check, and handoff flows.",
        awsComponents: ["CloudFormation"],
        mermaid: `flowchart LR
  Operator[Operator] --> CLI[Bootstrap CLI]
  CLI --> Account[Account API: Get Manifest]
  CLI --> Deployer[Install First Deployer]
  Deployer --> Puller[Install Puller via Deployer]
  Puller --> Health[Health Check]
  CLI --> Resume[Resume State]`,
      },
      {
        id: "ingest-sftp",
        name: "Ingest SFTP",
        originalName: "Ingest SFTP",
        formerCodename: "build-inbound-sftp-workflows",
        type: "skill",
        purpose:
          "Builds inbound SFTP workflows for partner file intake and processing.",
        awsComponents: ["Transfer Family", "Lambda", "EventBridge", "Secrets Manager", "S3"],
        mermaid: `flowchart TB
  subgraph AWS["AWS"]
    Connector[Transfer Family Connector]
    Poller[Lambda Poller]
    Schedule[EventBridge Schedule]
    Secrets[Secrets Manager]
    S3[S3 Destination]
  end
  Partner[Partner SFTP Server] --> Connector
  Secrets --> Connector
  Schedule --> Poller
  Poller --> Connector
  Connector --> Listing[Directory Listing]
  Listing --> S3
  Connector --> Transfer[File Transfer]
  Transfer --> S3`,
      },
      {
        id: "render-pdfs",
        name: "Render PDFs",
        originalName: "Render PDFs",
        formerCodename: "build-html-to-pdf",
        type: "skill",
        purpose:
          "Builds HTML-to-PDF generation workflows and supporting infrastructure.",
        awsComponents: ["Lambda"],
        mermaid: `flowchart TB
  Request[PDF Request] --> Validate[Validate Contract]
  Validate --> Resolve[Resolve Template]
  Resolve --> Registry[Template Registry]
  Resolve --> HTML[Render HTML]
  HTML --> Chromium[Headless Chromium]
  Chromium --> PDF[PDF Bytes]
  PDF --> Policy[Metadata Policy]
  Policy --> Output[Output Artifact]
  subgraph Lambda["AWS Lambda"]
    Validate
    Resolve
    HTML
    Chromium
  end`,
      },
      {
        id: "build-translators",
        name: "Build Translators",
        originalName: "Build Translators",
        formerCodename: "build-translate-service",
        type: "skill",
        purpose:
          "Builds translation and mapping functionality from PRD contracts.",
        awsComponents: ["Step Functions"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> API[Translate API]
  API --> Languages[Language Registry]
  API --> Mappings[Versioned Mapping Packs]
  Mappings --> Validate[Validation]
  Validate --> Preview[Preview]
  Preview --> Execute[Async Execution]
  Execute -.-> StepFn[Step Functions]
  Mappings -.-> Marketplace[Marketplace Registry]`,
      },
      {
        id: "pull-marketplace",
        name: "Pull Marketplace",
        originalName: "Pull Marketplace",
        formerCodename: "build-marketplace-puller",
        type: "skill",
        purpose:
          "Builds tenant-side marketplace reconciliation and deployment pull workflows.",
        awsComponents: ["CloudFormation StackSets"],
        mermaid: `flowchart TB
  Marketplace[Marketplace Webhooks] --> Puller[Puller Service]
  Puller --> Intake[Subscription Intake]
  Intake --> Reconcile[Desired-State Reconciliation]
  Reconcile --> Deps[Dependency Resolution]
  Reconcile --> Drift[Drift Repair]
  Reconcile --> Deployer[Deployer Handoff]
  Deployer --> Deploy[Component Deployment]`,
      },
      {
        id: "select-communication-audience",
        name: "Select Audiences",
        originalName: "Select Audiences",
        formerCodename: "select-communication-audience",
        type: "skill",
        purpose:
          "Builds auditable audience-selection logic and handoff schemas.",
        awsComponents: ["S3"],
        mermaid: `flowchart TB
  Sources[Source Systems] --> Selection[Audience Selection Logic]
  Selection --> Eligibility[Eligibility Filters]
  Eligibility --> Suppress[Suppression Rules]
  Suppress --> Cohort[Eligible Cohort]
  Cohort --> S3[S3: Handoff Artifact]
  S3 --> Downstream[Downstream Consumers]`,
      },
      {
        id: "build-solver-services",
        name: "Build Solvers",
        originalName: "Build Solvers",
        formerCodename: "build-solver-services",
        type: "skill",
        purpose:
          "Builds optimization solvers with data prep, solver core, and infrastructure.",
        awsComponents: ["AWS Glue", "CDK"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> SolverAPI[Solver API]
  SolverAPI --> DataPrep[Data Preparation]
  DataPrep --> Glue[AWS Glue PySpark]
  Glue --> Solver[Solver Core]
  Solver --> Output[Output Artifacts]
  CDK[CDK Infrastructure] -.-> SolverAPI`,
      },
      {
        id: "build-batch-workflows",
        name: "Orchestrate Batches",
        originalName: "Orchestrate Batches",
        formerCodename: "build-batch-workflows",
        type: "skill",
        purpose:
          "Builds batch workflows with Step Functions, Glue, idempotency, and cost gates.",
        awsComponents: ["Step Functions", "AWS Glue"],
        mermaid: `flowchart TB
  Input[Workflow Input] --> CostGate[Cost Gate Check]
  CostGate --> Shape{Execution Shape}
  Shape --> SFN[Step Functions]
  Shape --> Glue[AWS Glue]
  SFN --> Workers[Lambda Workers]
  Glue --> Workers
  Workers --> Output[Output Artifacts]`,
      },
      {
        id: "assemble-communications",
        name: "Assemble Communications",
        originalName: "Assemble Communications",
        formerCodename: "assemble-communication-runtime",
        type: "skill",
        purpose:
          "Composes audience, template, and provider execution into communication runtimes.",
        awsComponents: ["Step Functions", "AWS Glue"],
        mermaid: `flowchart TB
  Audience[Audience Cohort] --> Runtime[Runtime Assembly]
  Templates[Template Inventory] --> Runtime
  Runtime --> Candidates[Candidate Generation]
  Candidates --> Score[Scoring and Time Slotting]
  Score --> Allocate[Allocation Engine]
  Allocate --> Outputs[Output Artifacts]
  Outputs --> Dispatch[Dispatch Gateway]
  Dispatch --> Providers[Provider APIs]`,
      },
    ],
  },
  {
    id: "govern",
    name: "GOVERN / Compliance",
    tagline:
      "Enforce spend policies, unify metrics for audit, and protect secure access across all agents.",
    agents: [
      {
        id: "approve-spend",
        name: "Approve Spend",
        originalName: "Spend Policy Enforcer",
        formerCodename: "meowth",
        type: "building",
        purpose:
          "Runs approval workflows for spend limits with human task management system approvals and API updates.",
        awsComponents: [
          "EventBridge Scheduler",
          "Step Functions",
          "Lambda",
          "DynamoDB",
          "SSM",
          "CDK",
        ],
        mermaid: `flowchart TB
  subgraph AWS [AWS]
    Scheduler[EventBridge Scheduler] --> |StartExecution| SFN[Step Functions: spend-approval-flow]
    SFN --> Plan[Plan Lambda]
    Plan --> SSM[SSM: Threshold + Config]
    Plan --> Secrets[Secrets Manager]
    SFN --> Map[Map: Per Candidate User]
    Map --> Ledger[Cycle Ledger Check Lambda]
    Ledger --> DDB[DynamoDB: Cycle Ledger]
    Ledger --> |check running executions| SFN
    Map --> Create[Create Approval Task Lambda]
    Create --> Wait[WaitForTaskToken]
    Wait --> Apply[Apply Lambda]
    Apply --> DDB
    Map --> Aggregate[Aggregate Lambda]
    Aggregate --> CW[CloudWatch Metrics]
    WebhookLambda[HTM Webhook Lambda] --> |SendTaskSuccess| Wait
    WebhookLambda --> |SendTaskFailure| Denied[Denied: non-approver]
    SFN --> XRay[X-Ray Tracing]
  end
  Plan --> CursorAPI[Cursor Admin API: GET /teams/spend]
  Apply --> CursorUpdate[Cursor API: POST /teams/user-spend-limit]
  Create --> HTM[HTM: Approval Task + Token]
  HTM --> |task completed| WebhookLambda`,
      },
      {
        id: "unify-metrics",
        name: "Unify Metrics",
        originalName: "Observability Unification Service",
        formerCodename: "porygon",
        type: "building",
        purpose:
          "Normalizes metric definitions, units, time windows, and freshness across sources.",
        awsComponents: ["S3", "SSM"],
        mermaid: `flowchart TB
  VendorA[Vendor A Metrics] --> Ingest[Ingest + Classify]
  VendorB[Vendor B Metrics] --> Ingest
  VendorC[Vendor C Metrics] --> Ingest
  Ingest --> Normalize[Normalize Units + Windows + Freshness]
  Normalize --> Lexicon[Canonical Metric Lexicon]
  Lexicon --> Compare[Cross-Source Comparison]
  Compare --> Reconcile[Reconciliation Report]
  Compare --> Gaps[Coverage Gaps + Conflicts]
  subgraph AWS [AWS]
    S3[S3: Atomic Parquet] -.-> Ingest
    Athena[Athena] -.-> Compare
    SSM[SSM: Metric Definitions] --> Lexicon
  end
  Reconcile --> Dashboard[Dashboard Delivery]`,
      },
      {
        id: "secure-files",
        name: "Secure Files",
        originalName: "Secure Access Portal",
        formerCodename: "klefki",
        type: "building",
        purpose:
          "Builds Cognito-authenticated S3 file portals with per-user grants.",
        awsComponents: [
          "Cognito",
          "S3",
          "DynamoDB",
          "API Gateway",
          "Lambda",
          "CloudFront",
          "ACM",
          "CDK",
        ],
        mermaid: `flowchart TB
  User[Browser] --> CF[CloudFront: Custom Domain + ACM]
  subgraph AWS [AWS]
    CF --> Static[S3: Static SPA]
    CF --> APIGW[API Gateway: /api/*]
    APIGW --> Lambda[Lambda tRPC Router]
    Lambda --> DDB[DynamoDB: Per-User Grants]
    Lambda --> S3Files[Private S3: File Bucket]
    S3Files --> Presign[Presigned Download URL]
    Cognito[Cognito Managed Login] --> JWT[JWT Validation]
    JWT --> Lambda
    DDB --> |PK: AUDITOR#sub| GrantCheck[Grant Resolution]
    GrantCheck --> S3Files
    Route53[Route 53] --> CF
    ACM[ACM: us-east-1 Cert] --> CF
  end
  User --> Cognito
  Presign --> User
  Admin[Admin: audit-admin group] -.-> |AdminCreateUser + Grants| Lambda`,
      },
      {
        id: "unify-metrics-skill",
        name: "Unify Metrics",
        originalName: "Unify Metrics",
        formerCodename: "unify-metrics",
        type: "skill",
        purpose:
          "Defines, normalizes, reconciles, and publishes metrics across systems.",
        awsComponents: ["S3", "SSM"],
        mermaid: `flowchart TB
  Sources[Metric Sources] --> Define[Define Metrics]
  Define --> Normalize[Normalize Units and Windows]
  Normalize --> Reconcile[Reconcile Across Systems]
  Reconcile --> Publish[Publish Canonical Metrics]
  Publish --> S3[S3: Metric Artifacts]
  Publish --> SSM[SSM: Metric Definitions]
  S3 --> Consumers[Downstream Consumers]`,
      },
      {
        id: "analyze-atomic-data",
        name: "Analyze Atomic Data",
        originalName: "Analyze Atomic Data",
        formerCodename: "atomic-data",
        type: "skill",
        purpose:
          "Builds auditable atomic-plus-rollup data models, metrics, lineage, and dashboards.",
        awsComponents: ["S3", "AWS Glue", "CloudWatch", "Athena"],
        mermaid: `flowchart TB
  VendorAPI[Vendor API Data] --> Atomic[Atomic Call Facts]
  VendorAPI --> Rollup[Vendor Daily Rollups]
  Atomic --> Parquet[Parquet in S3]
  Rollup --> Parquet
  Parquet --> Glue[Glue PySpark ETL]
  Glue --> Derived[Derived Metrics Layer]
  Derived --> CloudWatch[CloudWatch Metrics]
  Derived --> Athena[Athena Reconciliation]
  CloudWatch --> Dashboard[Dashboard Delivery]`,
      },
    ],
  },
  {
    id: "data",
    name: "DATA LAYER / Trust Foundation",
    tagline:
      "Catalog, serve, and navigate trusted data products with lineage and governed access.",
    agents: [
      {
        id: "catalog-reports",
        name: "Catalog Reports",
        originalName: "Data Catalog Service",
        formerCodename: "delibird",
        type: "building",
        purpose:
          "Builds static report catalogs with validated metadata served from S3/CloudFront.",
        awsComponents: ["S3", "CloudFront", "CDK"],
        mermaid: `flowchart TB
  subgraph CLI [Operator CLI]
    Add[report-catalog add] --> Validate[Validate Schema + URLs]
    Validate --> JSON[Sorted reports.json]
    JSON --> Deploy[report-catalog deploy]
  end
  subgraph AWS [AWS]
    Deploy --> S3[S3: catalog/reports.json]
    S3 --> Invalidate[CloudFront Invalidation]
    S3Hosting[S3: Static Assets] --> OAC[Origin Access Control]
    OAC --> CF[CloudFront CDN]
    CDK[CDK Stack] --> S3
    CDK --> CF
  end
  CF --> Browser[Browser: Catalog Page]
  Browser --> Search[Search + Filter by Env]
  Search --> Links[Report Card Links]
  Links --> ExternalApps[Individual Report Apps with Own Auth]`,
      },
      {
        id: "build-reports",
        name: "Build Reports",
        originalName: "Reporting Engine",
        formerCodename: "hoothoot",
        type: "building",
        purpose:
          "Builds secure static reporting apps with scheduled refresh pipelines and SSO.",
        awsComponents: [
          "EventBridge Scheduler",
          "Lambda",
          "Step Functions",
          "Amplify",
          "Cognito",
          "SSM",
          "Secrets Manager",
          "CDK",
        ],
        mermaid: `flowchart TB
  subgraph AWS [AWS]
    Scheduler[EventBridge Scheduler] --> Refresh[Lambda or Step Functions Refresh]
    Refresh --> PersistAPI[Persist API: gremlin-async via SigV4]
    PersistAPI --> Neptune[Amazon Neptune]
    Refresh --> Artifacts[S3: JSON + CSV Report Artifacts]
    Artifacts --> Amplify[AWS Amplify Hosting]
    Cognito[Cognito: Microsoft Azure AD SSO] --> AppClient[Browser App Client]
    Secrets[Secrets Manager: SSO Config] --> Cognito
    SSM[SSM: Persist API URL] --> Refresh
    CDK[CDK Stack] --> Scheduler
    CDK --> Cognito
    CDK --> Amplify
  end
  User[Browser] --> Amplify
  Amplify --> |unauthenticated| Cognito
  AppClient --> |authenticated| Dashboard[Static HTML: Charts + Tables + KPIs]
  Dashboard --> |reads| Artifacts`,
      },
      {
        id: "navigate-platform",
        name: "Navigate Platform",
        originalName: "Platform Registry Service",
        formerCodename: "conkeldurr",
        type: "building",
        purpose:
          "Maps requests to platform products and determines integration or provisioning path.",
        awsComponents: [
          "CDK",
          "CloudFormation",
          "Step Functions",
          "Neptune",
          "S3",
          "API Gateway",
          "SSM",
        ],
        mermaid: `flowchart TB
  Request[User Request] --> Classify[Classify to Product]
  Classify --> Exists{Existing Deployment?}
  Exists --> |yes| Integrate[Integrate via Public API]
  Exists --> |no| Provision[Provision from PRD]
  subgraph ControlPlane [Control Plane Products]
    Account[Account Manager]
    Bootstrap[Bootstrap CLI]
    Build[Build Service]
    Marketplace[Marketplace Registry]
    Deployer[Product Deployer]
    Puller[Marketplace Puller]
  end
  subgraph TenantPlane [Tenant Plane Products]
    Persist[Persist: Neptune Graph]
    Connect[Connect: Partner Integrations]
    Translate[Translate: Mapping Engine]
    Product[Product: Flows + Invocations]
    Rules[Rules: Batch Decisioning]
    Lexicon[Lexicon: Governed Vocabulary]
  end
  Integrate --> ControlPlane
  Integrate --> TenantPlane
  Provision --> ControlPlane
  Provision --> TenantPlane`,
      },
      {
        id: "persist-graphs",
        name: "Persist Graphs",
        originalName: "Persist Graphs",
        formerCodename: "build-persist-service",
        type: "skill",
        purpose:
          "Builds graph persistence APIs, GraphSON contracts, and Neptune-oriented workflows.",
        awsComponents: ["Amazon Neptune"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> PersistAPI[Persist API]
  PersistAPI --> GraphSON[GraphSON Ingest]
  GraphSON --> Validate[Lexicon Validation]
  Validate --> IDs[Deterministic IDs]
  IDs --> Neptune[Amazon Neptune]
  PersistAPI --> BulkLoad[Neptune CSV Bulk Load]
  BulkLoad --> Neptune
  PersistAPI --> Query[Gremlin Query API]
  Query --> Neptune`,
      },
    ],
  },
  {
    id: "evolve",
    name: "EVOLVE / Continuous Compounding",
    tagline:
      "Continuously improve agents and products through UI regression detection, design translation, and marketing automation.",
    agents: [
      {
        id: "fix-ui",
        name: "Fix UI",
        originalName: "UI Regression Service",
        formerCodename: "audino",
        type: "building",
        purpose:
          "Diagnoses UI bugs, applies minimal fixes, and strengthens regression tests.",
        awsComponents: [],
        mermaid: `flowchart LR
  Bug[Bug Report + Repro Steps] --> Figma[Figma Design Reference]
  Figma --> Diff[UI vs Design Mismatch Analysis]
  Diff --> Git[Git Commit + Override Archaeology]
  Git --> RootCause[Root Cause Identification]
  RootCause --> Fix[Minimal Code Fix]
  Fix --> Tests[Add or Strengthen Design Tests]
  Tests --> Playwright[Playwright CI Run: Pass/Fail]
  Playwright --> Verify[Cross-Breakpoint Verification]`,
      },
      {
        id: "translate-designs",
        name: "Translate Designs",
        originalName: "Design Translation Engine",
        formerCodename: "sylveon",
        type: "building",
        purpose:
          "Converts Figma designs into existing frontend code while preserving logic and wiring.",
        awsComponents: [],
        mermaid: `flowchart LR
  Figma[Figma Section Frames] --> Extract[Extract Spacing + Typography + Layout]
  Extract --> Map[Map Figma to Code Components]
  Map --> Update[Update SCSS + Markup Only]
  Update --> Preserve[Preserve Handlers + State + API Wiring]
  Preserve --> Breakpoints[Breakpoint-Specific Verification]
  Breakpoints --> QA[QA Bug Log Checklist]
  QA --> Tests[Playwright Design Tests: test/design or test/browser]
  Tests --> CI[CI Green Confirmation]`,
      },
      {
        id: "orchestrate-marketing",
        name: "Orchestrate Marketing",
        originalName: "Marketing Stack Orchestrator",
        formerCodename: "braviary",
        type: "building",
        purpose:
          "Coordinates Google marketing stack rollout across GTM, GA4, Search Console, and Ads.",
        awsComponents: [],
        mermaid: `flowchart TB
  Braviary[Marketing Stack Orchestrator] --> Prerequisites[Prerequisites Checklist]
  Prerequisites --> GTM[Google Tag Manager: Account + Container]
  GTM --> |GTM-... ID| Castform[castform: Frontend Install]
  GTM --> GA4[GA4: Account + Property + Stream]
  GA4 --> |G-... via GTM Config Tag| Verify[Tag Assistant + Realtime]
  GA4 --> AdsLink[GA4 Product Links: Google Ads]
  GA4 --> SCLink[GA4 Product Links: Search Console]
  subgraph Google [Google Console Access]
    GSC[Search Console: Domain Verify + TXT]
    Ads[Google Ads: Auto-Tagging ON]
    AdsLink --> Ads
    SCLink --> GSC
  end
  Braviary --> Stakeholders[Stakeholder Admin Access Matrix]
  Stakeholders --> QA[QA Handoff Checklist]`,
      },
      {
        id: "inject-tags",
        name: "Inject Tags",
        originalName: "Tag Injection Service",
        formerCodename: "castform",
        type: "building",
        purpose:
          "Adds GTM snippets and inventories tracking events for GA4 data layer setup.",
        awsComponents: [],
        mermaid: `flowchart TB
  ContainerID[GTM Container ID: GTM-XXXXXXX] --> Castform[Tag Injection Service]
  Castform --> Detect[Detect Framework Entry]
  Detect --> Head[Head Script: gtm.js Loader]
  Detect --> Body[Body Noscript: iframe Fallback]
  Head --> Framework{Framework Adaptation}
  Body --> Framework
  Framework --> NextApp[Next.js App Router: layout.tsx]
  Framework --> NextPages[Next.js Pages: _document.tsx]
  Framework --> Vite[Vite: index.html]
  Framework --> Static[Static HTML: Base Layout]
  Castform --> Events[CTA Event Discovery]
  Events --> Inventory[Event Candidate Inventory]
  Inventory --> |engineer approval| DataLayer[dataLayer.push Events]
  DataLayer --> GA4[GA4 via GTM]
  GA4 -.-> GoogleAds[Google Ads Linking]`,
      },
      {
        id: "figma-to-code",
        name: "Translate Designs",
        originalName: "Translate Designs",
        formerCodename: "figma-to-code",
        type: "skill",
        purpose:
          "Converts Figma designs into existing frontend code.",
        awsComponents: [],
        mermaid: `flowchart LR
  Figma[Figma Designs] --> Extract[Extract Layout and Styles]
  Extract --> Map[Map to Code Components]
  Map --> Generate[Generate Frontend Code]
  Generate --> Verify[Verify Output]`,
      },
      {
        id: "test-responsiveness",
        name: "Test Responsiveness",
        originalName: "Test Responsiveness",
        formerCodename: "responsive-design-tests",
        type: "skill",
        purpose:
          "Creates responsive design tests across breakpoints and device lanes.",
        awsComponents: ["CodeBuild"],
        mermaid: `flowchart LR
  Figma[Figma Design] --> Intake[Intake Requirements]
  Intake --> Lane{Test Lane?}
  Lane --> Mocked[test/design Mocked Spec]
  Lane --> Browser[test/browser Real Device Spec]
  Mocked --> Playwright[Playwright Runner]
  Browser --> BrowserStack[BrowserStack Device Farm]
  Playwright --> CI[CI Report]
  BrowserStack --> CI`,
      },
      {
        id: "fix-frontends",
        name: "Fix Frontends",
        originalName: "Fix Frontends",
        formerCodename: "frontend-bug-fix",
        type: "skill",
        purpose:
          "Diagnoses frontend bugs and applies minimal regression-safe fixes.",
        awsComponents: ["CodeBuild"],
        mermaid: `flowchart LR
  Bug[Bug Report] --> Design[Figma Design Diff]
  Design --> Git[Git Commit Analysis]
  Git --> Fix[Minimal Code Fix]
  Fix --> Tests[Update Design Tests]
  Tests --> Verify[Run and Verify]`,
      },
    ],
  },
  {
    id: "interop",
    name: "Interoperability",
    tagline:
      "Bridge protocols, registries, and federated orchestration across external platforms and agent frameworks.",
    agents: [
      {
        id: "connect-flows",
        name: "Connect Flows",
        originalName: "Connect Flows",
        formerCodename: "build-connect-service",
        type: "skill",
        purpose:
          "Builds flow-spec primitives, partner flow calls, webhooks, and integrations.",
        awsComponents: ["Step Functions", "Lambda", "API Gateway"],
        mermaid: `flowchart TB
  PRD[PRD Contract] --> ConnectAPI[Connect API]
  ConnectAPI --> FlowSpec[Flow Spec Primitives]
  ConnectAPI --> Creds[Credentials and Tokens]
  ConnectAPI --> Webhooks[Webhook Endpoints]
  ConnectAPI --> SFTP[SFTP Integration]
  FlowSpec --> PartnerFlow[Partner Flow Calls]
  PartnerFlow --> BatchExec[Batch Executions]
  BatchExec -.-> StepFn[Step Functions]`,
      },
    ],
  },
];

export const ALL_AGENTS: Agent[] = PILLARS.flatMap((p) => p.agents);

export const CODENAME_TO_NAME: Record<string, string> = {};
for (const agent of ALL_AGENTS) {
  const codenames = agent.formerCodename.split(/\s*\/\s*/);
  for (const cn of codenames) {
    CODENAME_TO_NAME[cn.trim()] = agent.name;
  }
}

