"use client";

import { useState, useRef, useEffect, useCallback, type ReactNode } from "react";
import {
  PILLARS,
  ALL_AGENTS,
  type Agent,
  type Pillar,
} from "./data";
import {
  AIG_MAPPING_TABLE,
  AIG_MAPPING_INTRO,
  type FitLevel,
} from "./aig-mapping";

/* ─── Capgemini brand tokens ─── */
const CAP = {
  blue: "#0070AD",
  blueLight: "#12ABDB",
  blueDark: "#004C7F",
  navy: "#1B365D",
  navyLight: "#22406E",
  bg: "#F5F7FA",
  card: "#FFFFFF",
  border: "#DCE3EB",
  textPrimary: "#1B2A3D",
  textSecondary: "#5A6B7D",
  textMuted: "#8896A6",
};

type Selection =
  | { kind: "pillar"; pillarId: string }
  | { kind: "agent"; agentId: string }
  | { kind: "aig" }
  | { kind: "blueprint" }
  | { kind: "name-registry" }
  | { kind: "executive-summary" }
  | { kind: "solution-architecture" };

const FIT_COLORS: Record<FitLevel, { bg: string; fg: string }> = {
  "Direct fit": { bg: "#0070AD", fg: "#fff" },
  "Direct / partial fit": { bg: "#12ABDB", fg: "#fff" },
  "Partial fit": { bg: "#E8A317", fg: "#fff" },
  "Partial fit / extension needed": { bg: "#D4760A", fg: "#fff" },
  "Gap / new build likely": { bg: "#C1272D", fg: "#fff" },
};

function findAgentContext(agentId: string) {
  for (const p of PILLARS) {
    if (p.agents.some((a) => a.id === agentId)) {
      return { pillar: p };
    }
  }
  return null;
}

function AgentLink({
  name,
  onNavigate,
}: {
  name: string;
  onNavigate: (sel: Selection) => void;
}) {
  const agent = ALL_AGENTS.find(
    (a) => a.name === name || a.formerCodename === name,
  );
  if (!agent) return <>{name}</>;
  return (
    <button
      onClick={() => onNavigate({ kind: "agent", agentId: agent.id })}
      style={{
        background: "none",
        border: "none",
        padding: 0,
        cursor: "pointer",
        color: CAP.blue,
        fontWeight: 600,
        fontSize: "inherit",
        textDecoration: "underline",
        textDecorationColor: "rgba(0,112,173,0.3)",
        textUnderlineOffset: 2,
      }}
      onMouseEnter={(e) => {
        (e.currentTarget as HTMLButtonElement).style.textDecorationColor = CAP.blue;
      }}
      onMouseLeave={(e) => {
        (e.currentTarget as HTMLButtonElement).style.textDecorationColor =
          "rgba(0,112,173,0.3)";
      }}
    >
      {name}
    </button>
  );
}

function renderAgentLinks(
  text: string,
  onNavigate: (sel: Selection) => void,
): ReactNode {
  const allNames = ALL_AGENTS.map((a) => a.name).sort((a, b) => b.length - a.length);
  const pattern = new RegExp(`(${allNames.map(escapeRegex).join("|")})`, "g");
  const parts = text.split(pattern);
  return parts.map((part, i) => {
    const isKnown = ALL_AGENTS.some((a) => a.name === part);
    if (isKnown) return <AgentLink key={i} name={part} onNavigate={onNavigate} />;
    return part;
  });
}

function escapeRegex(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/* ─── Zoomable Image (lightbox on click) ─── */
function ZoomableImage({
  src,
  alt,
  style,
}: {
  src: string;
  alt: string;
  style?: React.CSSProperties;
}) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  useEffect(() => {
    if (open) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "";
    }
    return () => {
      document.body.style.overflow = "";
    };
  }, [open]);

  return (
    <>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={src}
        alt={alt}
        style={{ ...style, cursor: "zoom-in" }}
        onClick={() => setOpen(true)}
      />
      {open && (
        <div
          onClick={() => setOpen(false)}
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 99999,
            background: "rgba(0,0,0,0.85)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: 24,
            animation: "zoomableFadeIn .2s ease-out",
          }}
        >
          <style>{`
            @keyframes zoomableFadeIn { from { opacity: 0 } to { opacity: 1 } }
          `}</style>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setOpen(false);
            }}
            aria-label="Close"
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              background: "rgba(255,255,255,0.15)",
              border: "none",
              borderRadius: "50%",
              width: 40,
              height: 40,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              cursor: "pointer",
              color: "#fff",
              fontSize: 22,
              fontWeight: 300,
              lineHeight: 1,
              backdropFilter: "blur(6px)",
              transition: "background .15s",
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.background =
                "rgba(255,255,255,0.3)";
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.background =
                "rgba(255,255,255,0.15)";
            }}
          >
            ✕
          </button>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={src}
            alt={alt}
            onClick={(e) => e.stopPropagation()}
            style={{
              maxWidth: "calc(100vw - 48px)",
              maxHeight: "calc(100vh - 48px)",
              objectFit: "contain",
              borderRadius: 6,
              boxShadow: "0 8px 40px rgba(0,0,0,0.5)",
            }}
          />
        </div>
      )}
    </>
  );
}

function TypeBadge({ type }: { type: Agent["type"] }) {
  const styles: Record<Agent["type"], { bg: string; fg: string; border: string }> = {
    building: { bg: "rgba(0,112,173,0.10)", fg: CAP.blue, border: CAP.blue },
    runtime: { bg: "rgba(18,171,219,0.12)", fg: "#0090B8", border: "#12ABDB" },
    skill: { bg: "rgba(106,76,180,0.10)", fg: "#6A4CB4", border: "#8B6FD4" },
  };
  const s = styles[type];
  return (
    <span
      style={{
        display: "inline-block",
        padding: "3px 12px",
        borderRadius: 4,
        fontSize: 11,
        fontWeight: 700,
        letterSpacing: "0.06em",
        textTransform: "uppercase",
        background: s.bg,
        color: s.fg,
        border: `1px solid ${s.border}`,
      }}
    >
      {type}
    </span>
  );
}

function AwsChip({ label }: { label: string }) {
  return (
    <span
      style={{
        display: "inline-block",
        padding: "4px 12px",
        borderRadius: 4,
        fontSize: 12,
        fontWeight: 500,
        background: "#FFF4E5",
        color: "#8B5E0A",
        border: "1px solid #FADA9A",
      }}
    >
      {label}
    </span>
  );
}

function Breadcrumb({
  items,
}: {
  items: { label: string; onClick?: () => void }[];
}) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 8 }}>
      {items.map((item, i) => (
        <span key={i} style={{ display: "flex", alignItems: "center", gap: 6 }}>
          {i > 0 && <span style={{ color: CAP.textMuted, fontSize: 11 }}>/</span>}
          {item.onClick ? (
            <button
              onClick={item.onClick}
              style={{
                background: "none",
                border: "none",
                padding: 0,
                cursor: "pointer",
                fontSize: 12,
                fontWeight: 600,
                color: CAP.blue,
                letterSpacing: "0.04em",
              }}
            >
              {item.label}
            </button>
          ) : (
            <span style={{ fontSize: 12, fontWeight: 600, color: CAP.textMuted, letterSpacing: "0.04em" }}>
              {item.label}
            </span>
          )}
        </span>
      ))}
    </div>
  );
}

/* ─── Sidebar components ─── */

function SidebarSection({
  title,
  children,
  defaultOpen = true,
  active = false,
  onTitleClick,
  indent = 0,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  active?: boolean;
  onTitleClick?: () => void;
  indent?: number;
}) {
  const [open, setOpen] = useState(defaultOpen);
  const indentPx = 16 + indent * 14;
  return (
    <div style={{ marginBottom: 2 }}>
      <div style={{ display: "flex", alignItems: "center" }}>
        <button
          onClick={() => setOpen(!open)}
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "flex-end",
            width: indentPx + 20,
            paddingTop: 9,
            paddingBottom: 9,
            paddingLeft: indentPx,
            paddingRight: 4,
            border: "none",
            background: "none",
            cursor: "pointer",
            color: "rgba(255,255,255,0.45)",
            flexShrink: 0,
            boxSizing: "border-box",
          }}
        >
          <span
            style={{
              display: "inline-block",
              transform: open ? "rotate(90deg)" : "rotate(0deg)",
              transition: "transform 0.15s",
              fontSize: 8,
            }}
          >
            ▶
          </span>
        </button>
        <button
          onClick={() => { if (open) { setOpen(false); } else { setOpen(true); } onTitleClick?.(); }}
          style={{
            flex: 1,
            padding: "9px 16px 9px 2px",
            border: "none",
            background: "none",
            cursor: "pointer",
            fontWeight: 700,
            fontSize: 10,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: active ? "#fff" : "rgba(255,255,255,0.45)",
            textAlign: "left",
            transition: "color 0.1s",
          }}
          onMouseEnter={(e) => {
            if (!active) (e.currentTarget as HTMLButtonElement).style.color = "rgba(255,255,255,0.7)";
          }}
          onMouseLeave={(e) => {
            if (!active) (e.currentTarget as HTMLButtonElement).style.color = "rgba(255,255,255,0.45)";
          }}
        >
          {title}
        </button>
      </div>
      {open && <div>{children}</div>}
    </div>
  );
}

function SidebarItem({
  label,
  active,
  onClick,
  indent = 0,
  icon,
  muted = false,
}: {
  label: string;
  active: boolean;
  onClick: () => void;
  indent?: number;
  icon?: string;
  muted?: boolean;
}) {
  return (
    <button
      onClick={onClick}
      style={{
        display: "flex",
        alignItems: "center",
        gap: 8,
        width: "100%",
        padding: `5px 16px 5px ${18 + indent * 14}px`,
        border: "none",
        background: active ? "rgba(18,171,219,0.15)" : "none",
        borderLeft: active ? `3px solid ${CAP.blueLight}` : "3px solid transparent",
        cursor: "pointer",
        fontSize: muted ? 12 : 13,
        fontWeight: active ? 600 : 400,
        color: active ? "#fff" : muted ? "rgba(255,255,255,0.55)" : "rgba(255,255,255,0.72)",
        textAlign: "left",
        transition: "all 0.1s",
        fontStyle: muted ? "italic" : "normal",
      }}
      onMouseEnter={(e) => {
        if (!active) (e.currentTarget as HTMLButtonElement).style.background = "rgba(255,255,255,0.06)";
      }}
      onMouseLeave={(e) => {
        if (!active) (e.currentTarget as HTMLButtonElement).style.background = "none";
      }}
    >
      {icon && <span style={{ fontSize: 13, opacity: 0.6 }}>{icon}</span>}
      <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{label}</span>
    </button>
  );
}

/* ─── Content panels ─── */

function PillarPanel({ pillar, onSelect }: { pillar: Pillar; onSelect: (sel: Selection) => void }) {
  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <Breadcrumb items={[
          { label: "Blueprint Decomposition", onClick: () => onSelect({ kind: "blueprint" }) },
          { label: pillar.name },
        ]} />
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: "8px 0 0", lineHeight: 1.1 }}>
          {pillar.name}
        </h1>
        <p style={{ fontSize: 16, color: CAP.textSecondary, marginTop: 12, maxWidth: 640, lineHeight: 1.6 }}>
          {pillar.tagline}
        </p>
        <p style={{ fontSize: 13, color: CAP.textMuted, marginTop: 8 }}>
          {pillar.agents.length} agents
        </p>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(380px, 1fr))", gap: 20 }}>
        {pillar.agents.map((agent) => (
          <div
            key={agent.id}
            style={{
              background: CAP.card,
              borderRadius: 10,
              border: `1px solid ${CAP.border}`,
              boxShadow: "0 1px 4px rgba(27,54,93,0.06)",
              overflow: "hidden",
              cursor: "pointer",
              transition: "box-shadow 0.15s, border-color 0.15s",
            }}
            onClick={() => onSelect({ kind: "agent", agentId: agent.id })}
            onMouseEnter={(e) => { const el = e.currentTarget as HTMLDivElement; el.style.boxShadow = "0 4px 16px rgba(0,112,173,0.12)"; el.style.borderColor = CAP.blue; }}
            onMouseLeave={(e) => { const el = e.currentTarget as HTMLDivElement; el.style.boxShadow = "0 1px 4px rgba(27,54,93,0.06)"; el.style.borderColor = CAP.border; }}
          >
            <div style={{ padding: "20px 24px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 8 }}>
                <TypeBadge type={agent.type} />
                <span style={{ fontSize: 12, color: CAP.textMuted, fontStyle: "italic" }}>{agent.formerCodename}</span>
              </div>
              <h3 style={{ fontSize: 18, fontWeight: 700, color: CAP.blue, margin: "0 0 8px" }}>{agent.name}</h3>
              <p style={{ fontSize: 13, color: CAP.textSecondary, lineHeight: 1.6, margin: "0 0 12px", display: "-webkit-box", WebkitLineClamp: 3, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                {agent.purpose}
              </p>
              {agent.awsComponents.length > 0 && (
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                  {agent.awsComponents.slice(0, 4).map((c) => <AwsChip key={c} label={c} />)}
                  {agent.awsComponents.length > 4 && <span style={{ fontSize: 12, color: CAP.textMuted, alignSelf: "center" }}>+{agent.awsComponents.length - 4} more</span>}
                </div>
              )}
            </div>
            <div style={{ borderTop: `1px solid ${CAP.border}`, padding: "12px 24px", background: "#FAFBFD" }}>
              <ZoomableImage src={`/catalog/${agent.id}.png`} alt={`${agent.name} architecture`} style={{ maxWidth: "100%", height: "auto", maxHeight: 180, objectFit: "contain", objectPosition: "left center" }} />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}


function AgentPanel({ agent, onSelect }: { agent: Agent; onSelect: (sel: Selection) => void }) {
  const ctx = findAgentContext(agent.id);

  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <Breadcrumb items={[
          { label: "Blueprint Decomposition", onClick: () => onSelect({ kind: "blueprint" }) },
          ...(ctx ? [
            { label: ctx.pillar.name, onClick: () => onSelect({ kind: "pillar", pillarId: ctx.pillar.id }) },
          ] : []),
          { label: agent.name },
        ]} />
        <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 8, marginTop: 8 }}>
          <TypeBadge type={agent.type} />
        </div>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: "8px 0 0", lineHeight: 1.1 }}>
          {agent.name}
        </h1>
        <p style={{ fontSize: 14, color: CAP.textMuted, margin: "8px 0 0", fontStyle: "italic" }}>
          Formerly <strong style={{ color: CAP.textSecondary }}>{agent.formerCodename}</strong>
        </p>
      </div>

      <div style={{ marginBottom: 32 }}>
        <h2 style={sectionHeading}>Purpose</h2>
        <p style={{ fontSize: 15, color: CAP.textPrimary, lineHeight: 1.7, margin: 0 }}>
          {renderAgentLinks(agent.purpose, onSelect)}
        </p>
      </div>

      {agent.awsComponents.length > 0 && (
        <div style={{ marginBottom: 32 }}>
          <h2 style={sectionHeading}>AWS Components</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {agent.awsComponents.map((c) => <AwsChip key={c} label={c} />)}
          </div>
        </div>
      )}

      <div>
        <h2 style={sectionHeading}>Architecture Diagram</h2>
        <div style={{ background: CAP.card, borderRadius: 10, border: `1px solid ${CAP.border}`, padding: 24, boxShadow: "0 1px 4px rgba(27,54,93,0.06)", overflow: "auto" }}>
          <ZoomableImage src={`/catalog/${agent.id}.png`} alt={`${agent.name} architecture diagram`} style={{ maxWidth: "100%", height: "auto" }} />
        </div>
      </div>

      {ctx && ctx.pillar.agents.length > 1 && (
        <div style={{ marginTop: 40 }}>
          <h2 style={sectionHeading}>Other agents in {ctx.pillar.name}</h2>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {ctx.pillar.agents.filter((a) => a.id !== agent.id).map((a) => (
              <button
                key={a.id}
                onClick={() => onSelect({ kind: "agent", agentId: a.id })}
                style={{ padding: "6px 14px", borderRadius: 6, border: `1px solid ${CAP.border}`, background: CAP.card, cursor: "pointer", fontSize: 13, fontWeight: 500, color: CAP.blue, transition: "all 0.1s" }}
                onMouseEnter={(e) => { const b = e.currentTarget as HTMLButtonElement; b.style.borderColor = CAP.blue; b.style.background = "rgba(0,112,173,0.04)"; }}
                onMouseLeave={(e) => { const b = e.currentTarget as HTMLButtonElement; b.style.borderColor = CAP.border; b.style.background = CAP.card; }}
              >
                {a.name}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function NameRegistryPanel({ onSelect }: { onSelect: (sel: Selection) => void }) {
  const [typeFilter, setTypeFilter] = useState<string>("all");
  const [searchTerm, setSearchTerm] = useState("");

  type RegistryEntry = {
    newName: string;
    formerCodename: string;
    description: string;
    type: Agent["type"];
    pillar: string;
    agentId: string;
  };

  const entries: RegistryEntry[] = [];

  for (const p of PILLARS) {
    for (const a of p.agents) {
      entries.push({
        newName: a.name,
        formerCodename: a.formerCodename,
        description: a.purpose,
        type: a.type,
        pillar: p.name,
        agentId: a.id,
      });
    }
  }

  const filtered = entries.filter((e) => {
    if (typeFilter !== "all" && e.type !== typeFilter) return false;
    if (searchTerm) {
      const term = searchTerm.toLowerCase();
      return (
        e.newName.toLowerCase().includes(term) ||
        e.formerCodename.toLowerCase().includes(term) ||
        e.description.toLowerCase().includes(term) ||
        e.pillar.toLowerCase().includes(term)
      );
    }
    return true;
  });

  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: CAP.blueLight, margin: "0 0 8px" }}>Reference</p>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.1 }}>Agent Registry</h1>
        <p style={{ fontSize: 16, color: CAP.textSecondary, marginTop: 12, maxWidth: 640, lineHeight: 1.6 }}>
          Cross-reference table mapping AIG-consistent platform terminology to former codenames and original functional names for all agents and skills.
        </p>
      </div>

      <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
        <input
          type="text"
          placeholder="Search names..."
          value={searchTerm}
          onChange={(e) => setSearchTerm(e.target.value)}
          style={{ padding: "7px 14px", borderRadius: 6, border: `1px solid ${CAP.border}`, fontSize: 13, color: CAP.textPrimary, background: "#fff", minWidth: 200 }}
        />
        <select value={typeFilter} onChange={(e) => setTypeFilter(e.target.value)} style={{ padding: "7px 14px", borderRadius: 6, border: `1px solid ${CAP.border}`, fontSize: 13, color: CAP.textPrimary, background: "#fff" }}>
          <option value="all">All Types</option>
          <option value="building">Building</option>
          <option value="runtime">Runtime</option>
          <option value="skill">Skill</option>
        </select>
        <span style={{ fontSize: 13, color: CAP.textMuted, alignSelf: "center" }}>
          {filtered.length} of {entries.length} entries
        </span>
      </div>

      <div style={{ overflowX: "auto", borderRadius: 8, border: `1px solid ${CAP.border}`, boxShadow: "0 1px 4px rgba(27,54,93,0.06)" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, whiteSpace: "normal" }}>
          <thead>
            <tr style={{ background: CAP.navy }}>
              <th style={thStyle}>Name</th>
              <th style={thStyle}>Former Codename</th>
              <th style={thStyle}>Description</th>
              <th style={thStyle}>Type</th>
              <th style={thStyle}>Pillar</th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((entry, idx) => (
              <tr key={`${entry.type}-${entry.newName}`} style={{ borderTop: `1px solid ${CAP.border}`, background: idx % 2 === 0 ? "#fff" : "#FAFBFD" }}>
                <td style={{ ...tdStyle, fontWeight: 600 }}>
                  <button
                    onClick={() => onSelect({ kind: "agent", agentId: entry.agentId })}
                    style={{ background: "none", border: "none", padding: 0, cursor: "pointer", color: CAP.blue, fontWeight: 600, fontSize: "inherit", textDecoration: "underline", textDecorationColor: "rgba(0,112,173,0.3)", textUnderlineOffset: 2, textAlign: "left" }}
                    onMouseEnter={(e) => { (e.currentTarget as HTMLButtonElement).style.textDecorationColor = CAP.blue; }}
                    onMouseLeave={(e) => { (e.currentTarget as HTMLButtonElement).style.textDecorationColor = "rgba(0,112,173,0.3)"; }}
                  >
                    {entry.newName}
                  </button>
                </td>
                <td style={{ ...tdStyle, fontStyle: "italic", color: CAP.textMuted }}>{entry.formerCodename}</td>
                <td style={{ ...tdStyle, fontSize: 12, color: CAP.textSecondary, lineHeight: 1.5 }}>{entry.description}</td>
                <td style={tdStyle}>
                  <TypeBadge type={entry.type} />
                </td>
                <td style={{ ...tdStyle, fontSize: 12 }}>{entry.pillar}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ─── Blueprint Decomposition Panel ─── */

const BLUEPRINT_PILLARS = Array.from(
  new Set(AIG_MAPPING_TABLE.map((r) => r.pillar)),
);

const PILLAR_ACCENTS: Record<string, string> = {
  "BUILD / Agent School": CAP.blue,
  "RUN / Agent Core": CAP.blueLight,
  "INTEROPERABILITY": "#6A4CB4",
  "GOVERN": "#D4760A",
  "DATA LAYER": "#0090B8",
  "EVOLVE": "#2E7D32",
  "AWS Infrastructure Foundation": "#E8A317",
  "Multi-Cloud / External Platform Connectivity": "#C1272D",
};

function BlueprintDecompositionPanel({ onSelect, isMobile }: { onSelect: (sel: Selection) => void; isMobile: boolean }) {
  const grouped = new Map<string, typeof AIG_MAPPING_TABLE>();
  for (const row of AIG_MAPPING_TABLE) {
    const existing = grouped.get(row.pillar) ?? [];
    existing.push(row);
    grouped.set(row.pillar, existing);
  }

  const stripNoise = (name: string) =>
    name
      .replace(/\s*\(likely requires new build\s*\/?\s*extension\)\s*/gi, "")
      .replace(/\s*\(likely requires new build\)\s*/gi, "")
      .replace(/\s*likely requires new build\s*\/?\s*extension\s*/gi, "")
      .replace(/\s*likely requires new build\s*/gi, "")
      .trim();

  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.1 }}>Blueprint Decomposition</h1>
        <p style={{ fontSize: 16, color: CAP.textSecondary, marginTop: 12, maxWidth: 720, lineHeight: 1.6 }}>
          Capgemini agent candidates mapped to each architecture component, grouped by AIG pillar. Click any agent to view its detail page.
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 32 }}>
        {Array.from(grouped.entries()).map(([pillar, rows]) => {
          const accent = PILLAR_ACCENTS[pillar] ?? CAP.blue;
          return (
            <div
              key={pillar}
              id={`bp-${pillar}`}
              style={{
                background: CAP.card,
                borderRadius: 12,
                border: `1px solid ${CAP.border}`,
                boxShadow: "0 1px 4px rgba(0,0,0,0.04)",
              }}
            >
              <div
                style={{
                  position: "sticky",
                  top: 0,
                  zIndex: 5,
                  padding: isMobile ? "12px 16px" : "16px 24px",
                  background: accent,
                  display: "flex",
                  alignItems: isMobile ? "flex-start" : "center",
                  flexWrap: isMobile ? "wrap" : undefined,
                  gap: isMobile ? 8 : 12,
                  borderRadius: "12px 12px 0 0",
                  boxShadow: "0 2px 8px rgba(0,0,0,0.1)",
                }}
              >
                <h2 style={{ fontSize: isMobile ? 15 : 17, fontWeight: 700, color: "#fff", margin: 0, letterSpacing: "-0.01em" }}>{pillar}</h2>
                <span style={{ fontSize: 12, fontWeight: 600, color: "rgba(255,255,255,0.7)", background: "rgba(255,255,255,0.15)", padding: "2px 10px", borderRadius: 99 }}>
                  {rows.length} component{rows.length !== 1 ? "s" : ""}
                </span>
                {(() => {
                  const matchedPillar = PILLARS.find((p) => p.name.toLowerCase().startsWith(pillar.toLowerCase()));
                  if (!matchedPillar) return null;
                  return (
                    <button
                      onClick={() => onSelect({ kind: "pillar", pillarId: matchedPillar.id })}
                      style={{
                        marginLeft: "auto",
                        padding: "4px 12px",
                        fontSize: 12,
                        fontWeight: 600,
                        color: "rgba(255,255,255,0.9)",
                        background: "transparent",
                        border: "1px solid rgba(255,255,255,0.35)",
                        borderRadius: 6,
                        cursor: "pointer",
                        transition: "all 0.15s",
                        whiteSpace: "nowrap",
                      }}
                      onMouseEnter={(e) => {
                        e.currentTarget.style.background = "rgba(255,255,255,0.15)";
                        e.currentTarget.style.borderColor = "rgba(255,255,255,0.6)";
                        e.currentTarget.style.color = "#fff";
                      }}
                      onMouseLeave={(e) => {
                        e.currentTarget.style.background = "transparent";
                        e.currentTarget.style.borderColor = "rgba(255,255,255,0.35)";
                        e.currentTarget.style.color = "rgba(255,255,255,0.9)";
                      }}
                    >
                      View Catalog
                    </button>
                  );
                })()}
              </div>

              <div style={{ padding: "8px 0" }}>
                {rows.map((row, idx) => {
                  const agentNames = row.candidateAgents
                    .split(";")
                    .map((s) => stripNoise(s.trim()))
                    .filter(Boolean);

                  return (
                    <div
                      key={row.num}
                      style={{
                        display: isMobile ? "flex" : "grid",
                        flexDirection: isMobile ? "column" : undefined,
                        gridTemplateColumns: isMobile ? undefined : "200px 1fr",
                        alignItems: "start",
                        padding: isMobile ? "12px 16px" : "14px 24px",
                        gap: isMobile ? 10 : 20,
                        borderBottom: idx < rows.length - 1 ? `1px solid ${CAP.border}` : "none",
                      }}
                    >
                      <div style={{ paddingTop: 4 }}>
                        <span style={{ fontSize: 14, fontWeight: 600, color: CAP.textPrimary, lineHeight: 1.4 }}>
                          {row.component}
                        </span>
                      </div>

                      <div style={isMobile
                        ? { display: "flex", flexWrap: "wrap", gap: 6 }
                        : { display: "flex", flexDirection: "column", flexWrap: "wrap", gap: 6, height: 108, alignContent: "flex-start" }
                      }>
                        {agentNames.map((name) => {
                          const agent = ALL_AGENTS.find((a) => a.name === name);
                          const boxStyle: React.CSSProperties = {
                            width: isMobile ? "auto" : 210,
                            padding: "6px 12px",
                            borderRadius: 6,
                            border: `1px solid ${CAP.border}`,
                            fontSize: 13,
                            fontWeight: 600,
                            lineHeight: 1.3,
                            whiteSpace: "nowrap",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            textAlign: "center",
                            boxSizing: "border-box",
                          };
                          if (agent) {
                            return (
                              <button
                                key={name}
                                onClick={() => onSelect({ kind: "agent", agentId: agent.id })}
                                style={{
                                  ...boxStyle,
                                  background: "#fff",
                                  color: CAP.blue,
                                  cursor: "pointer",
                                  transition: "all 0.15s",
                                }}
                                onMouseEnter={(e) => {
                                  e.currentTarget.style.background = CAP.blue;
                                  e.currentTarget.style.color = "#fff";
                                  e.currentTarget.style.borderColor = CAP.blue;
                                }}
                                onMouseLeave={(e) => {
                                  e.currentTarget.style.background = "#fff";
                                  e.currentTarget.style.color = CAP.blue;
                                  e.currentTarget.style.borderColor = CAP.border;
                                }}
                              >
                                {name}
                              </button>
                            );
                          }
                          return (
                            <span key={name} style={{ ...boxStyle, background: CAP.bg, color: CAP.textMuted, fontWeight: 500 }}>
                              {name}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function AigMappingPanel({ onSelect }: { onSelect: (sel: Selection) => void }) {
  const [pillarFilter, setPillarFilter] = useState<string>("all");
  const [fitFilter, setFitFilter] = useState<string>("all");

  const uniquePillars = Array.from(new Set(AIG_MAPPING_TABLE.map((r) => r.pillar)));
  const uniqueFits: FitLevel[] = ["Direct fit", "Direct / partial fit", "Partial fit", "Partial fit / extension needed", "Gap / new build likely"];
  const filtered = AIG_MAPPING_TABLE.filter((r) => {
    if (pillarFilter !== "all" && r.pillar !== pillarFilter) return false;
    if (fitFilter !== "all" && r.fit !== fitFilter) return false;
    return true;
  });

  const onNavigate = useCallback((sel: Selection) => onSelect(sel), [onSelect]);

  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: CAP.blueLight, margin: "0 0 8px" }}>Architecture Mapping</p>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.1 }}>AIG Platform Mapping</h1>
        <p
          style={{ fontSize: 16, color: CAP.textSecondary, marginTop: 12, maxWidth: 640, lineHeight: 1.6 }}
          dangerouslySetInnerHTML={{ __html: AIG_MAPPING_INTRO.replace(/\*\*(.*?)\*\*/g, "<strong>$1</strong>").replace(/\*(.*?)\*/g, "<em>$1</em>").replace(/\n\n/g, "<br/><br/>") }}
        />
      </div>

      <div>
        <h2 style={{ fontSize: 20, fontWeight: 700, color: CAP.textPrimary, marginBottom: 16 }}>Full Mapping Table</h2>
        <div style={{ display: "flex", gap: 12, marginBottom: 16, flexWrap: "wrap" }}>
          <select value={pillarFilter} onChange={(e) => setPillarFilter(e.target.value)} style={{ padding: "7px 14px", borderRadius: 6, border: `1px solid ${CAP.border}`, fontSize: 13, color: CAP.textPrimary, background: "#fff" }}>
            <option value="all">All Pillars</option>
            {uniquePillars.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
          <select value={fitFilter} onChange={(e) => setFitFilter(e.target.value)} style={{ padding: "7px 14px", borderRadius: 6, border: `1px solid ${CAP.border}`, fontSize: 13, color: CAP.textPrimary, background: "#fff" }}>
            <option value="all">All Fit Levels</option>
            {uniqueFits.map((f) => <option key={f} value={f}>{f}</option>)}
          </select>
          <span style={{ fontSize: 13, color: CAP.textMuted, alignSelf: "center" }}>{filtered.length} of {AIG_MAPPING_TABLE.length} rows</span>
        </div>
        <div style={{ overflowX: "auto", borderRadius: 8, border: `1px solid ${CAP.border}`, boxShadow: "0 1px 4px rgba(27,54,93,0.06)" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, whiteSpace: "normal" }}>
            <thead>
              <tr style={{ background: CAP.navy }}>
                <th style={thStyle}>#</th>
                <th style={thStyle}>Pillar / Layer</th>
                <th style={thStyle}>AIG Component</th>
                <th style={thStyle}>Candidate Agent(s)</th>
                <th style={thStyle}>Fit</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((row, idx) => {
                const fitColor = FIT_COLORS[row.fit] ?? { bg: CAP.textMuted, fg: "#fff" };
                return (
                  <tr key={row.num} style={{ borderTop: `1px solid ${CAP.border}`, background: idx % 2 === 0 ? "#fff" : "#FAFBFD" }}>
                    <td style={tdStyle}>{row.num}</td>
                    <td style={{ ...tdStyle, fontWeight: 600, color: CAP.textPrimary }}>{row.pillar}</td>
                    <td style={tdStyle}>{row.component}</td>
                    <td style={tdStyle}>{renderAgentLinks(row.candidateAgents, onNavigate)}</td>
                    <td style={tdStyle}>
                      <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 4, fontSize: 11, fontWeight: 600, background: fitColor.bg, color: fitColor.fg, whiteSpace: "nowrap" }}>{row.fit}</span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function ExecutiveSummaryPanel() {
  const headingStyle: React.CSSProperties = {
    fontSize: 20,
    fontWeight: 700,
    color: CAP.textPrimary,
    margin: "40px 0 16px",
    lineHeight: 1.3,
    letterSpacing: "-0.01em",
  };

  const paragraphStyle: React.CSSProperties = {
    fontSize: 15,
    color: CAP.textPrimary,
    lineHeight: 1.8,
    margin: "0 0 16px",
  };

  const calloutStyle: React.CSSProperties = {
    background: "rgba(0,112,173,0.06)",
    borderLeft: `4px solid ${CAP.blue}`,
    padding: "16px 20px",
    borderRadius: "0 8px 8px 0",
    margin: "20px 0",
    fontSize: 15,
    fontWeight: 600,
    color: CAP.navy,
    lineHeight: 1.6,
  };

  const tbdStyle: React.CSSProperties = {
    background: "#FFF8E8",
    border: "1px solid #F0D78C",
    borderRadius: 8,
    padding: "16px 20px",
    margin: "20px 0",
    fontSize: 13,
    color: "#7A5B10",
    lineHeight: 1.6,
  };

  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: CAP.blueLight, margin: "0 0 8px" }}>
          Capgemini × AIG
        </p>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.1 }}>
          Executive Summary
        </h1>
        <p style={{ fontSize: 16, color: CAP.textSecondary, marginTop: 12, maxWidth: 640, lineHeight: 1.6 }}>
          A governed enterprise platform for agentic AI — from proof to production at scale.
        </p>
      </div>

      <h2 id="es-understanding" style={headingStyle}>Understanding AIG&apos;s Need</h2>
      <p style={paragraphStyle}>
        AIG&apos;s challenge is not whether teams can build AI agents. They already can. Across the enterprise, teams are using tools and frameworks such as Anthropic Claude Code, GitHub Copilot, Amazon Q, Google Vertex, and others to create agents that support underwriting, engineering, documentation, operations, and other business needs.
      </p>
      <p style={paragraphStyle}>
        The enterprise challenge is whether AIG can govern, audit, trust, and scale those agents before fragmented development becomes the default operating model. Without a common platform, agent adoption will fragment across teams, frameworks, data sources, and lines of business. Compliance and data-access assumptions will vary by agent. Runtime behavior will be difficult to inspect. Audit trails will be incomplete. Remediation costs will increase as more agents move toward production without common controls.
      </p>
      <p style={paragraphStyle}>
        Capgemini understands AIG&apos;s objective as the creation of a single governed foundation for enterprise agentic AI. The platform must preserve the flexibility of AIG teams to use appropriate tools and frameworks while giving the AI COE, Legal, Compliance, Security, Data, and business leadership a common way to govern every agent from birth through every runtime decision.
      </p>
      <p style={paragraphStyle}>
        Capgemini&apos;s response is therefore not a proposal for a standalone agent tool or a collection of AI assistants. It is a proposal to help AIG build, prove, and scale the enterprise operating layer for governed agentic AI.
      </p>

      <h2 id="es-approach" style={headingStyle}>Capgemini&apos;s Approach</h2>
      <p style={paragraphStyle}>
        Capgemini proposes to deliver AIG&apos;s Agentic Platform across the four pillars defined in the RFP — BUILD / Agent School, RUN / Agent Core, GOVERN, and EVOLVE — supported by the foundational Data Layer.
      </p>
      <p style={paragraphStyle}>
        The mechanism at the center of our approach is simple: <strong>make every agent governable by turning it into a certified capability.</strong>
      </p>
      <p style={paragraphStyle}>
        A certified capability is an agent, tool, workflow, skill, evaluator, orchestration pattern, knowledge service, or external platform function that has been registered, evaluated, approved, and made observable under common enterprise controls. Each certified capability is governed through a capability contract that defines its approved operating boundaries, including ownership, purpose, framework, approved data, allowed tools, policy constraints, runtime limits, human oversight, telemetry, evaluation, and re-certification triggers.
      </p>
      <p style={paragraphStyle}>
        This approach treats agentic AI as an enterprise operating model, not as prompt engineering or static workflow automation. AIG&apos;s platform must do more than help teams build agents. It must define how agents are admitted into the enterprise, how they coordinate with tools and other agents, how policies are enforced at runtime, how decisions are traced, and how successful patterns become reusable assets.
      </p>
      <p style={paragraphStyle}>
        Agent School uses the capability contract to onboard, evaluate, and certify agents before deployment. Agent Core uses the same contract to enforce behavior at runtime. GOVERN and the Data Layer use the contract to enforce policy, preserve lineage, control access, and reconstruct what happened after execution. EVOLVE uses the contract to identify reusable skills, orchestration patterns, corrections, and improvement opportunities.
      </p>
      <p style={paragraphStyle}>
        This is how AIG can govern agents built in different frameworks without forcing teams to rebuild them. The platform does not require every team to use the same development tool. Instead, it requires every agent to pass through the same governance, certification, runtime enforcement, and audit model.
      </p>
      <p style={paragraphStyle}>
        The result is a common enterprise control plane for heterogeneous agents: teams can keep building with the tools that make them productive, while AIG applies one standard for certification, runtime control, observability, data governance, and auditability.
      </p>

      <h2 id="es-risk" style={headingStyle}>How the Platform Controls Risk</h2>
      <div style={calloutStyle}>No certificate, no runtime.</div>
      <p style={paragraphStyle}>
        Agents that pass Agent School receive an immutable certificate confirming that a specific agent version has been approved to operate under defined conditions. Agents that fail Agent School do not enter runtime. The platform issues a deficiency report. Configuration, knowledge, guardrail, metadata, or training-gap issues may be remediated within Agent School under COE governance; design, code, security, architecture, tool-use, or business-logic failures return to the originating team for correction and re-submission.
      </p>
      <p style={paragraphStyle}>
        At runtime, Agent Core enforces the agent&apos;s approved operating boundaries. Calls to tools, data sources, models, APIs, systems of record, or external agents that are not approved by the agent&apos;s certificate and capability contract are blocked and logged. Approved calls are mediated through governed runtime controls, with the execution record preserved for audit and improvement.
      </p>
      <p style={paragraphStyle}>
        This moves governance outside the agent. Agents are not trusted to self-police access to tools, data, models, APIs, or external systems. The platform enforces approved boundaries, records execution events, and routes high-risk, low-confidence, policy-sensitive, or business-critical outputs for human review where required.
      </p>
      <p style={paragraphStyle}>
        The architecture also treats observability as foundational. Agent actions, LLM calls, data access, tool invocation, policy decisions, challenger flags, human interventions, and feedback events are recorded so AIG can reconstruct agent behavior from platform records rather than from manual after-the-fact investigation.
      </p>

      <h2 id="es-phase1" style={headingStyle}>What Phase 1 Will Prove</h2>
      <p style={paragraphStyle}>
        Capgemini understands Phase 1 as a full-platform proof and operational foundation, not a limited demonstration. AIG has asked the selected partner to build and integrate the platform end-to-end, then prove it using three real AIG agents across three frameworks and three data profiles.
      </p>
      <p style={paragraphStyle}>Phase 1 will prove three things.</p>
      <p style={paragraphStyle}>
        <strong>First</strong>, it will prove the technical lifecycle: agents can be registered, mapped to capability contracts, connected to governed knowledge sources, trained only where gaps exist, evaluated, certified, run through Agent Core, monitored, audited, and routed for re-certification when required.
      </p>
      <p style={paragraphStyle}>
        <strong>Second</strong>, it will prove the governance model: the AI COE, Legal, Compliance, Security, Data, LOB owners, originating teams, and platform operations can participate in a defined certification and runtime-control process with clear decision rights.
      </p>
      <p style={paragraphStyle}>
        <strong>Third</strong>, it will prove the operating model: AIG can staff and run agentic AI as an enterprise capability, not as a series of disconnected software projects. The work requires architecture, governance, semantic modeling, runtime engineering, data stewardship, agent engineering, operational monitoring, and human escalation design.
      </p>
      <p style={paragraphStyle}>The three POC agents test different dimensions of this model:</p>
      <p style={paragraphStyle}>
        <strong>UW Companion</strong> proves governed knowledge-intensive underwriting support.<br />
        <strong>S3 Modernisation Agent</strong> proves governed code-generation and modernization support.<br />
        <strong>Genlite</strong> proves governed containerized agent execution on AWS ECS Fargate.
      </p>
      <p style={paragraphStyle}>
        Together, these agents prove that AIG can bring agents from different frameworks into one governed platform, certify them against common standards, run them on shared AWS infrastructure, enforce capability boundaries at runtime, preserve full auditability, and produce a repeatable onboarding playbook for the next line of business.
      </p>
      <p style={paragraphStyle}>
        Capgemini currently estimates Phase 1 as a 12–16 week effort supported by a focused cross-functional team of approximately 12–15 roles, subject to confirmation during proposal finalization and dependent on AIG access, environment readiness, POC agent availability, control-owner participation, and approval of the delivery plan.
      </p>
      <p style={paragraphStyle}>
        Before Phase 1 sign-off, Capgemini will produce the LOB onboarding playbook required by AIG and support the knowledge transfer needed for the COE to onboard the next line of business without vendor dependency.
      </p>

      <h2 id="es-scale" style={headingStyle}>Path to Enterprise Scale</h2>
      <p style={paragraphStyle}>
        Capgemini&apos;s proposed approach is designed to scale from the Phase 1 POC to enterprise-wide deployment without requiring a platform rebuild.
      </p>
      <p style={paragraphStyle}>The scale-out model has three principles.</p>
      <p style={paragraphStyle}>
        <strong>First</strong>, framework choice is preserved, but governance is standardized. AIG teams can continue using appropriate tools and frameworks, while the platform imposes common registration, certification, runtime enforcement, data governance, observability, and audit requirements.
      </p>
      <p style={paragraphStyle}>
        <strong>Second</strong>, enterprise work is decomposed into reusable governed capabilities. The platform should not simply layer AI assistance onto existing workflows. As AIG onboards additional agents and use cases, common operational primitives — such as data movement, comparison, validation, classification, escalation, and orchestration — can be converted into certified skills, reusable patterns, and governed workflow components.
      </p>
      <p style={paragraphStyle}>
        <strong>Third</strong>, the platform compounds with use. Reusable skills, orchestration patterns, prompt templates, connectors, evaluation methods, policy controls, knowledge structures, and feedback loops can be certified and reused across lines of business. Over time, this reduces the cost and risk of onboarding additional agents while improving governance consistency.
      </p>
      <p style={paragraphStyle}>
        The COE becomes increasingly self-sufficient through knowledge transfer, administrator enablement, documentation, playbooks, delivery governance, and operating-model support. The scale-out plan in the full response will describe how AIG can move from the initial three-agent proof to sequenced onboarding across additional lines of business and corporate functions.
      </p>

      <h2 id="es-why" style={headingStyle}>Why Capgemini</h2>
      <p style={paragraphStyle}>
        Capgemini brings the combination of enterprise architecture, AI engineering, cloud implementation, data governance, security, delivery management, organizational change, and regulated-industry transformation experience required for a program of this scope.
      </p>
      <p style={paragraphStyle}>
        For AIG, the selected partner must do more than build technology. The partner must help translate AIG&apos;s agentic AI vision into a governed enterprise platform that can operate across business lines, frameworks, data domains, compliance obligations, and technology environments.
      </p>
      <p style={paragraphStyle}>
        Capgemini&apos;s approach is differentiated by treating enterprise agent systems as operational organizations, not collections of copilots or static workflows. The work is not simply to add AI assistants to existing processes; it is to decompose enterprise work into governed capabilities, define how those capabilities coordinate, and operate them with the engineering rigor expected of distributed enterprise systems.
      </p>
      <p style={paragraphStyle}>
        This matters because agentic AI will fail at scale if it is treated as prompt engineering alone. AIG&apos;s platform must support certification, runtime enforcement, observability, auditability, versioning, rollback, telemetry, evaluation, human oversight, and continuous improvement. Capgemini&apos;s proposed approach combines enterprise architecture, AI and GenAI engineering, AWS-native execution, data governance, responsible AI, and operating-model enablement to help AIG move from fragmented agent creation to governed enterprise-scale agent operations.
      </p>
      <div style={tbdStyle}>
        <strong>TBD:</strong> This section should be strengthened with Capgemini-approved proof points, relevant insurance or regulated-industry examples, named references, team credentials, AWS credentials or partner status if applicable, and any AIG-specific relationship context.
      </div>

      <h2 id="es-compliance" style={headingStyle}>Proposal Navigation and Compliance Matrix</h2>
      <p style={paragraphStyle}>
        Capgemini has organized this response to follow AIG&apos;s requested structure, sequencing, and terminology. The body of the response provides the substantive detail for the proposed approach, including methodology, solution architecture, resources, assumptions, pricing, and delivery plan.
      </p>
      <p style={paragraphStyle}>
        A requirement-by-requirement compliance matrix is included in Appendix A to support evaluator navigation. The matrix identifies each RFP requirement, our response status, the proposal section where the requirement is addressed, and any applicable assumptions or dependencies.
      </p>
    </div>
  );
}

function SolutionArchitecturePanel() {
  const headingStyle: React.CSSProperties = {
    fontSize: 20,
    fontWeight: 700,
    color: CAP.textPrimary,
    margin: "40px 0 16px",
    lineHeight: 1.3,
    letterSpacing: "-0.01em",
  };

  const paragraphStyle: React.CSSProperties = {
    fontSize: 15,
    color: CAP.textPrimary,
    lineHeight: 1.8,
    margin: "0 0 16px",
  };

  const calloutStyle: React.CSSProperties = {
    background: "rgba(0,112,173,0.06)",
    borderLeft: `4px solid ${CAP.blue}`,
    padding: "16px 20px",
    borderRadius: "0 8px 8px 0",
    margin: "20px 0",
    fontSize: 15,
    fontWeight: 600,
    color: CAP.navy,
    lineHeight: 1.6,
  };

  const subheadingStyle: React.CSSProperties = {
    fontSize: 17,
    fontWeight: 600,
    color: CAP.textPrimary,
    margin: "28px 0 12px",
    lineHeight: 1.4,
  };

  const figureStyle: React.CSSProperties = {
    border: `1px solid ${CAP.border}`,
    borderRadius: 10,
    padding: "20px",
    margin: "20px 0",
    background: CAP.card,
    boxShadow: "0 1px 4px rgba(27,54,93,0.06)",
    overflow: "auto",
    textAlign: "center" as const,
  };

  const figureCaptionStyle: React.CSSProperties = {
    fontSize: 13,
    fontWeight: 600,
    color: CAP.textSecondary,
    fontStyle: "italic",
    margin: "8px 0 0",
  };

  const figureIconStyle: React.CSSProperties = {
    fontSize: 28,
    opacity: 0.35,
    marginBottom: 8,
  };

  const listStyle: React.CSSProperties = {
    fontSize: 15,
    color: CAP.textPrimary,
    lineHeight: 1.8,
    margin: "0 0 16px",
    paddingLeft: 24,
  };

  const listItemStyle: React.CSSProperties = {
    marginBottom: 6,
  };

  const adrCardStyle: React.CSSProperties = {
    background: CAP.card,
    border: `1px solid ${CAP.border}`,
    borderRadius: 8,
    padding: "14px 18px",
    marginBottom: 10,
    boxShadow: "0 1px 3px rgba(27,54,93,0.04)",
  };

  const adrLabelStyle: React.CSSProperties = {
    fontSize: 13,
    fontWeight: 700,
    color: CAP.blue,
    marginBottom: 4,
  };

  const adrTextStyle: React.CSSProperties = {
    fontSize: 14,
    color: CAP.textPrimary,
    lineHeight: 1.7,
    margin: 0,
  };

  return (
    <div>
      <div style={{ padding: "48px 0 32px", borderBottom: `2px solid ${CAP.border}`, marginBottom: 40 }}>
        <p style={{ fontSize: 12, fontWeight: 700, letterSpacing: "0.1em", textTransform: "uppercase", color: CAP.blueLight, margin: "0 0 8px" }}>
          Capgemini × AIG
        </p>
        <h1 style={{ fontSize: 36, fontWeight: 800, color: CAP.navy, letterSpacing: "-0.02em", margin: 0, lineHeight: 1.1 }}>
          Solution Architecture
        </h1>
        <p style={{ fontSize: 16, color: CAP.textSecondary, marginTop: 12, maxWidth: 640, lineHeight: 1.6 }}>
          A governed enterprise platform architecture for agentic AI — organized around AIG&apos;s required pillars.
        </p>
      </div>

      <p style={paragraphStyle}>
        AIG&apos;s requirement is not for another agent development tool. It is for a governed enterprise platform that can take agents already being built across AIG, certify them, run them, govern them, audit them, and improve them without allowing fragmentation to become the operating model.
      </p>
      <p style={paragraphStyle}>
        Capgemini proposes a productionized agent platform architecture organized around AIG&apos;s required pillars: BUILD / Agent School, RUN / Agent Core, GOVERN, EVOLVE, and the Data Layer. AWS provides the primary infrastructure foundation, while the interoperability layer allows externally hosted agents and platform-native capabilities to participate in governed missions through approved interfaces.
      </p>
      <p style={paragraphStyle}>The platform is designed around one control model:</p>
      <div style={calloutStyle}>
        &ldquo;Contract defines. Certificate approves. Registry operationalizes. Agent Core enforces.&rdquo;
      </div>
      <p style={paragraphStyle}>
        This means every mission-participating agent or callable capability has an approved operating boundary, a certification or approval status, an operational registry record, and runtime enforcement. Agents do not self-police access to tools, data, models, APIs, systems of record, or external agents. Agent Core enforces approved boundaries at runtime and records the evidence needed for audit, regulatory review, and re-certification.
      </p>

      {/* ─── 6.1 End-to-End Platform Architecture ─── */}
      <h2 id="sa-6-1" style={headingStyle}>6.1 End-to-End Platform Architecture</h2>

      <h3 id="sa-6-1-1" style={subheadingStyle}>6.1.1 Architecture Objective</h3>
      <p style={paragraphStyle}>
        Capgemini will deliver AIG&apos;s AI Agent Platform as a governed enterprise operating layer for agentic AI. The architecture allows agents from multiple frameworks and business domains to be registered, evaluated, certified, run, monitored, audited, and continuously improved under common enterprise controls.
      </p>
      <p style={paragraphStyle}>
        AIG teams can continue using appropriate development tools and frameworks. The platform does not require every agent to be rewritten into one development framework before onboarding. However, framework choice does not create governance exceptions. Agents must expose the metadata, interfaces, telemetry, data boundaries, control points, and evidence required by Agent School and Agent Core.
      </p>
      <p style={paragraphStyle}>
        AIG has clarified that Phase 1 must deliver every required component in Sections 4 and 6 end-to-end across the three POC agents. Some capabilities may seed in Phase 1 and mature during scale-out, but Phase 1 must demonstrate a standardized, productionized platform — not only reference architecture, tools, or playbooks.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-1-a.png" alt="End-to-End Platform View" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-A — End-to-End Platform View</p>
      </div>
      <p style={paragraphStyle}>
        AIG&apos;s Agentic Platform is organized as a governed closed-loop architecture. Agent School certifies agents and approved external capabilities before runtime participation. Agent Core runs certified agents and enforces approved boundaries. GOVERN and the Data Layer supply policy, access, classification, and lineage controls across build-time and runtime. EVOLVE uses runtime evidence, human corrections, challenger findings, and reusable patterns to trigger improvement and re-certification. External Platforms connect through registration, approval, and the Interoperability Layer, while AWS provides the infrastructure foundation for the governed platform.
      </p>

      <h3 id="sa-6-1-2" style={subheadingStyle}>6.1.2 Core Architectural Principles</h3>
      <p style={paragraphStyle}>
        <strong>Every mission-participating agent must be certified.</strong> Every agent participating in an AIG-governed mission, including sub-agents and challenger agents, must pass through Agent School or an equivalent external capability approval process. Developer-desktop agents that do not participate in runtime missions are outside the governed runtime scope.
      </p>
      <p style={paragraphStyle}>
        <strong>Every agent becomes a certified capability.</strong> A certified capability may be an agent, workflow, tool, evaluator, orchestration pattern, knowledge service, external platform function, or reusable skill. To participate in AIG missions, it must be registered, evaluated, approved, observable, and governed.
      </p>
      <p style={paragraphStyle}>
        <strong>Every certified capability has a capability contract.</strong> The capability contract defines ownership, purpose, framework, approved missions, prohibited uses, approved data access, allowed tools and APIs, model access, policy constraints, guardrails, runtime limits, human oversight, telemetry obligations, evaluation criteria, and re-certification triggers.
      </p>
      <p style={paragraphStyle}>
        <strong>Certification is version-specific.</strong> A certificate applies to a specific agent version evaluated against a specific capability contract version. Material changes to the agent, prompt, model, data access, tools, policy, knowledge base, or runtime boundary can trigger re-evaluation or re-certification.
      </p>
      <p style={paragraphStyle}>
        <strong>Runtime governance sits outside the agent.</strong> Agent Core mediates governed capability boundaries. Calls not approved by the agent&apos;s active certificate and capability contract are blocked and logged.
      </p>
      <p style={paragraphStyle}>
        <strong>Certification is lifecycle governance.</strong> Runtime incidents, human corrections, challenger findings, policy changes, data changes, knowledge-base refreshes, and model changes can trigger targeted re-test, suspension, revocation, or full re-certification.
      </p>

      <h3 id="sa-6-1-3" style={subheadingStyle}>6.1.3 Platform Layer Overview</h3>
      <p style={paragraphStyle}>
        <strong>BUILD / Agent School</strong> certifies agents before runtime participation. It manages registration, framework adaptation, capability contracts, knowledge governance, gap training, guardrail alignment, evaluation, certification, registry publication, remediation, and re-certification.
      </p>
      <p style={paragraphStyle}>
        <strong>RUN / Agent Core</strong> runs certified agents and enforces approved runtime boundaries. It validates certificates, mediates governed calls, orchestrates missions, routes model access, supports human-in-the-loop and challenger review, records audit evidence, and feeds runtime events back into re-certification.
      </p>
      <p style={paragraphStyle}>
        <strong>GOVERN</strong> supplies policy, compliance, responsible AI, access-control, IP protection, escalation, and revocation logic. Governance is embedded into build-time certification and runtime enforcement.
      </p>
      <p style={paragraphStyle}>
        <strong>The Data Layer</strong> provides the trust foundation: approved data access, classification, LOB isolation, lineage, knowledge-base governance, training data provenance, and decision traceability.
      </p>
      <p style={paragraphStyle}>
        <strong>EVOLVE</strong> converts runtime evidence, human corrections, challenger findings, reusable patterns, and policy updates into improvement, re-certification, and reusable enterprise assets.
      </p>
      <p style={paragraphStyle}>
        <strong>The Interoperability Layer</strong> allows externally hosted agents and platform-native capabilities to be registered, invoked, governed, and audited through the Protocol Bridge, External Agent Registry, and Federated Orchestration.
      </p>
      <p style={paragraphStyle}>
        <strong>AWS Infrastructure Foundation</strong> provides compute, orchestration, storage, identity, security, observability, model access, deployment, and cost attribution.
      </p>

      <h3 id="sa-6-1-3-1" style={subheadingStyle}>6.1.3.1 BUILD: End-to-End</h3>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-e2e-1.png" alt="BUILD / Agent School — End-to-End Certification Flow" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B2 — BUILD / Agent School — End-to-End Certification Flow</p>
      </div>
      <p style={paragraphStyle}>
        BUILD operates as a progressive certification pipeline. A candidate agent enters through the Birthing Engine, is normalized through the Framework Adapter Layer, mapped to a capability contract, connected to governed knowledge and training inputs, aligned with compliance standards and guardrails, evaluated across AIG&apos;s required dimensions, and either certified or routed to remediation. Certified agents are published to registries and handed off to RUN / Agent Core for runtime enforcement. Failed agents receive deficiency reports and return to Agent School or the originating owner for remediation before re-evaluation.
      </p>

      <h3 id="sa-6-1-3-2" style={subheadingStyle}>6.1.3.2 RUN: End-to-End</h3>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-e2e-run.png" alt="RUN / Agent Core — End-to-End Runtime Enforcement Flow" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B3 — RUN / Agent Core — End-to-End Runtime Enforcement Flow</p>
      </div>
      <p style={paragraphStyle}>
        RUN operates as the governed runtime for certified agents. A certified agent is admitted only after Agent Registry lookup, certificate validation, and capability contract checks. Agent Core then executes the mission through the Runtime Engine, Mission Memory, orchestration, agent network coordination, and capability enforcement. Calls to models, tools, APIs, data sources, and external capabilities are mediated through approved runtime controls. Challenger review and human-in-the-loop review are invoked where required by policy, risk, confidence, or the capability contract. Agent outputs, model calls, tool calls, data access, external invocations, human decisions, and challenger findings are preserved in the immutable audit trail and observability layer. Runtime evidence feeds the adaptive feedback loop and can trigger re-certification through Agent School.
      </p>

      <h3 id="sa-6-1-3-3" style={subheadingStyle}>6.1.3.3 GOVERN: End-to-End</h3>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-e2e-govern.png" alt="GOVERN — End-to-End Governance Lifecycle" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B4 — GOVERN — End-to-End Governance Lifecycle</p>
      </div>
      <p style={paragraphStyle}>
        GOVERN operates as the lifecycle control plane for the agent platform. AIG control owners define human-readable rules, responsible AI principles, data access policies, IP protection requirements, and escalation rules. These controls are operationalized through the Compliance Standards Library, Guardrail Engine, Evaluation Criteria, and Runtime Policy Rules. At build time, the controls shape capability contracts, boundary tests, and certification decisions. At runtime, they drive approved-call enforcement, data access checks, model registry checks, HITL / challenger triggers, and suspension or kill-switch actions. Audit evidence, incidents, findings, and policy updates feed re-certification and revocation workflows.
      </p>

      <h3 id="sa-6-1-3-4" style={subheadingStyle}>6.1.3.4 DATA LAYER: End-to-End</h3>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-e2e-data.png" alt="Data Layer — End-to-End Trust Foundation" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B5 — Data Layer — End-to-End Trust Foundation</p>
      </div>
      <p style={paragraphStyle}>
        The Data Layer governs source inputs from approval through runtime use and audit. Source documents, code repositories, structured data, APIs, and systems of record are approved, classified, scoped by LOB or tenant, and governed by retention and residency rules. Approved sources feed versioned knowledge bases, COE-validated knowledge maps, training datasets, provenance records, and refresh triggers. These artifacts support build-time certification through capability contracts, evaluation inputs, and certificate linkage. At runtime, Agent Core checks approved data access before use, records decision lineage, and preserves immutable evidence so AIG can respond to regulatory queries about what data led to an agent decision.
      </p>

      <h3 id="sa-6-1-3-5" style={subheadingStyle}>6.1.3.5 EVOLVE: End-to-End</h3>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-e2e-evolve.png" alt="EVOLVE — Continuous Compounding Lifecycle" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B6 — EVOLVE — Continuous Compounding Lifecycle</p>
      </div>
      <p style={paragraphStyle}>
        EVOLVE converts runtime experience into reusable enterprise assets and re-certification triggers. Audit evidence, human corrections, challenger findings, incidents, performance metrics, and policy / data / model changes are analyzed to identify improvement opportunities, reusable patterns, candidate skills, orchestration patterns, and re-certification needs. Reusable assets are governed and certified before publication to the Skill Library, Orchestration Library, prompt / guardrail templates, and COE onboarding playbooks. The result is faster onboarding, safer reuse, less duplicate build, and more consistent governance as AIG scales across LOBs.
      </p>

      <h3 id="sa-6-1-3-6" style={subheadingStyle}>6.1.3.6 INTEROPERABILITY: End-to-End</h3>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-e2e-interop.png" alt="Interoperability Layer — End-to-End External Capability Governance" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B7 — Interoperability Layer — End-to-End External Capability Governance</p>
      </div>
      <p style={paragraphStyle}>
        The Interoperability Layer governs externally hosted agents and platform-native capabilities from onboarding through runtime mission participation. External capabilities are approved through Agent School and governed by an external capability contract. The External Agent Registry records ownership, protocol, approved use, data exchange, and review requirements. Federated Orchestration coordinates mission participation, while the Protocol Bridge mediates MCP, A2A, REST, and platform-specific APIs. External platforms such as Palantir AIP, Google Vertex AI, Azure / Copilot Studio, and SaaS embedded agents participate in governed missions without bypassing Agent Core, Mission Memory, audit evidence, HITL, or challenger review.
      </p>

      <h3 id="sa-6-1-4" style={subheadingStyle}>6.1.4 Capability Contract, Certificate, Registry, and Evidence Model</h3>
      <p style={paragraphStyle}>
        AIG&apos;s platform requires a clean separation between specification, approval, runtime status, and evidence.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-1-b.png" alt="Contract / Certificate / Registry Model" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-B — Contract / Certificate / Registry Model</p>
      </div>
      <p style={paragraphStyle}>
        The capability contract defines the approved operating boundaries for an agent or capability. Evaluation evidence records how the agent performed against required controls. The certificate approves a specific agent version against a specific contract version and references the evaluation results. The Agent Registry operationalizes the current active contract, active certificate, runtime eligibility, suspension, revocation, and re-certification status. Agent Core validates the registry, certificate, and contract before runtime execution. Evidence records support audit, regulatory review, and future re-certification.
      </p>
      <p style={paragraphStyle}>
        <strong>The Capability Contract</strong> defines approved behavior and operating boundaries. It is used by Agent School for evaluation and by Agent Core for runtime enforcement.
      </p>
      <p style={paragraphStyle}>
        <strong>The Certificate</strong> records that a specific agent version passed evaluation against a specific contract version. It references the contract, evaluation results, approved capabilities, approved data permissions, approved model access, guardrail configuration, human oversight requirements, certification timestamp, expiration or review date, and revocation status.
      </p>
      <p style={paragraphStyle}>
        <strong>The Agent Registry</strong> maintains operational status: active contract, active certificate, owner, LOB, framework, runtime eligibility, suspension, revocation, and re-certification state.
      </p>
      <p style={paragraphStyle}>
        <strong>The Evidence Records</strong> preserve evaluation results, scores by dimension, training data versions, knowledge source versions, policy versions, deficiency reports, approvals, human decisions, challenger results, and runtime audit events.
      </p>
      <p style={paragraphStyle}>
        Eight-dimension evaluation results are published with the certificate. Scores by dimension are recorded and queryable for audit and re-certification.
      </p>
      <p style={paragraphStyle}>
        The certificate storage mechanism will be finalized with AIG. Acceptable patterns may include S3 Object Lock with versioning and KMS encryption, AWS QLDB, blockchain / DLT-based proof, or another AIG-approved immutable, queryable, regulator-ready store. Capgemini&apos;s proposed AWS-native default is immutable object storage plus an operational registry record, subject to AIG architecture and security review.
      </p>

      <h3 id="sa-6-1-5" style={subheadingStyle}>6.1.5 End-to-End Agent Lifecycle</h3>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-1-c.png" alt="Agent Lifecycle Flow" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-C — Agent Lifecycle Flow</p>
      </div>
      <p style={paragraphStyle}>
        The platform manages agents through a lifecycle certification process. Candidate agents are registered, adapted, mapped to a capability contract, connected to governed data and knowledge, gap-trained where required, evaluated, and either certified or returned for remediation. Certified agents are published to registries and run in Agent Core under runtime enforcement. Runtime evidence, human corrections, challenger findings, policy changes, data changes, and model changes can trigger re-certification through Agent School.
      </p>
      <p style={paragraphStyle}>
        A candidate agent enters Agent School through registration, framework adaptation, capability-contract definition, data and knowledge governance, gap training, and evaluation. If the agent passes the required evaluation dimensions, the Certification Service issues an immutable certificate and the agent is published to the appropriate registries. If the agent fails, Agent School issues a deficiency report and routes the agent to the appropriate remediation path before re-submission.
      </p>
      <p style={paragraphStyle}>
        &ldquo;No rebuild&rdquo; means AIG does not need to functionally rewrite agent business logic into a single platform framework as a precondition for onboarding. Wrappers, adapters, containerization changes, telemetry additions, interface adjustments, and control additions may be required to satisfy the Framework Adapter Layer and Agent School certification process. If certification exposes agent-side defects, Capgemini will partner with the owning team; the owning team will make business-logic or agent-code fixes unless otherwise agreed.
      </p>
      <p style={paragraphStyle}>
        Once certified, the agent is handed off to Agent Core. Agent Core validates the certificate, enforces the capability contract, mediates governed calls, logs activity, invokes human or challenger review where required, and routes evidence back to Agent School and EVOLVE.
      </p>

      <h3 id="sa-6-1-6" style={subheadingStyle}>6.1.6 Phase 1 POC Coverage</h3>
      <p style={paragraphStyle}>Phase 1 proves the full platform lifecycle across AIG&apos;s three POC agents:</p>
      <ul style={listStyle}>
        <li style={listItemStyle}><strong>UW Companion on Anthropic Agent SDK</strong> proves governed onboarding and runtime for a knowledge-intensive underwriting agent.</li>
        <li style={listItemStyle}><strong>S3 Modernisation Agent on Claude Code</strong> proves that code-generation agents can be certified and governed without weakening security, runtime control, or auditability.</li>
        <li style={listItemStyle}><strong>Genlite on LangChain / AWS ECS Fargate</strong> proves that a containerized, infrastructure-complex agent can enter the same certification and runtime governance model.</li>
      </ul>
      <p style={paragraphStyle}>
        Together, these POC agents demonstrate multi-framework onboarding, capability contracts, governed knowledge bases, gap training, automated evaluation, immutable certification, approved-call enforcement, auditability, external platform integration, and a repeatable LOB onboarding playbook.
      </p>

      <h3 id="sa-6-1-fal" style={subheadingStyle}>Framework Adapter Layer</h3>
      <p style={paragraphStyle}>
        The Framework Adapter Layer allows agents built in different frameworks to enter a common Agent School certification process. The Phase 1 adapters cover Anthropic Agent SDK, Claude Code, and LangChain / ECS Fargate, with the same pattern extensible to other approved frameworks.
      </p>
      <p style={paragraphStyle}>
        Adapters normalize metadata, interfaces, tool and capability declarations, telemetry hooks, control points, and evidence packaging. They preserve business logic where possible, but they do not waive certification: agents that cannot expose required governance, telemetry, interface, or evidence requirements receive deficiency reports and may require remediation before certification.
      </p>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-1-d.png" alt="Framework Adapter Layer" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.1-D — Framework Adapter Layer: Normalizing Heterogeneous Agents for Certification</p>
      </div>

      <h3 id="sa-6-1-7" style={subheadingStyle}>6.1.7 Capgemini Agent and Skill Assets</h3>
      <p style={paragraphStyle}>
        Capgemini will leverage and adapt existing agent and skill assets to accelerate implementation. These assets include patterns for routing, marketplace and registry operations, agent runtime, orchestration, audit analysis, metrics, data access, tenant isolation, engineering standards, and delivery automation.
      </p>
      <p style={paragraphStyle}>
        The architecture does not assume that every AIG-required component already exists as a finished Capgemini asset. Capgemini will use existing patterns where applicable and define, extend, or build missing capabilities during Phase 1. A detailed mapping of AIG-required capabilities to relevant Capgemini agents and skills will be provided in the architecture appendix and reflected in the delivery plan and compliance matrix.
      </p>

      {/* ─── 6.2 AWS Infrastructure Architecture ─── */}
      <h2 id="sa-6-2" style={headingStyle}>6.2 AWS Infrastructure Architecture</h2>

      <h3 id="sa-6-2-1" style={subheadingStyle}>6.2.1 AWS Architecture Objective</h3>
      <p style={paragraphStyle}>
        AWS is the primary infrastructure foundation for AIG&apos;s Agentic Platform. Capgemini will deploy platform-specific services within AIG&apos;s existing AWS landing zone and align with AIG&apos;s networking, IAM, logging, monitoring, CI/CD, infrastructure-as-code, and security baselines.
      </p>
      <p style={paragraphStyle}>The AWS architecture supports five objectives:</p>
      <ul style={listStyle}>
        <li style={listItemStyle}>shared runtime execution for certified agents;</li>
        <li style={listItemStyle}>multiple workload patterns, including event-driven, containerized, orchestrated, and batch workloads;</li>
        <li style={listItemStyle}>governed model access, auditability, and evidence capture;</li>
        <li style={listItemStyle}>scale from Phase 1 to enterprise rollout;</li>
        <li style={listItemStyle}>cost attribution by agent, mission, LOB, model, environment, and workflow.</li>
      </ul>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-2-a.png" alt="AWS Reference Architecture" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.2-A — AWS Reference Architecture</p>
      </div>
      <p style={paragraphStyle}>
        AWS provides the infrastructure foundation for AIG&apos;s Agentic Platform. Runtime execution uses Lambda and ECS Fargate. Orchestration and batch workflows use Step Functions, EventBridge, and AWS Glue. Model access is governed through Amazon Bedrock and the LLM Gateway. Registries use DynamoDB and S3-backed metadata patterns. Certification, evaluation, and audit evidence are stored in immutable encrypted storage. IAM, SSO, KMS, Secrets Manager, CloudWatch, CloudTrail, CDK, CloudFormation, and cost-attribution services provide the security, observability, deployment, and FinOps foundation for the platform.
      </p>

      <h3 id="sa-6-2-2" style={subheadingStyle}>6.2.2 AWS Service Patterns</h3>
      <p style={paragraphStyle}>
        Capgemini proposes a workload-specific AWS architecture rather than a single runtime for all agents.
      </p>
      <p style={paragraphStyle}>
        Event-driven runtime and control-plane APIs use Lambda, API Gateway, and EventBridge. Containerized agents use ECS Fargate and ECR, including the Genlite POC agent. Batch, ETL, knowledge preparation, training data preparation, and evaluation workloads use Step Functions, Distributed Map, Glue, Lambda workers, S3, Glue Data Catalog, and Parquet where appropriate.
      </p>
      <p style={paragraphStyle}>
        Model access uses Amazon Bedrock through a governed LLM Gateway. Every model used in a certified mission, including externally hosted model use, must be approved through the Model Registry and logged for audit and cost attribution.
      </p>
      <p style={paragraphStyle}>
        Operational registries use DynamoDB, S3-backed metadata, and approved search / discovery layers where needed. Certification, evaluation, lineage, and audit evidence use immutable encrypted storage such as S3 Object Lock, AWS QLDB, DLT-based proof, or another AIG-approved mechanism.
      </p>
      <p style={paragraphStyle}>
        Identity, security, and secrets management align to AIG standards using IAM, AIG-approved SSO, KMS, Secrets Manager, VPC controls, security groups, and private endpoints where required. Observability and audit align to AIG standards using CloudWatch, CloudTrail, X-Ray or OpenTelemetry-compatible patterns, SIEM integration, and required logging baselines.
      </p>
      <p style={paragraphStyle}>
        Deployment uses AWS CDK, CloudFormation, StackSets where required, and AIG-approved CI/CD and IaC standards. Cost attribution uses AWS Cost and Usage Reports, Cost Explorer, Budgets, cost allocation tags, CloudWatch custom metrics, LLM Gateway usage records, and chargeback or showback reporting.
      </p>

      <h3 id="sa-6-2-3" style={subheadingStyle}>6.2.3 Build and Run Environment Topology</h3>
      <p style={paragraphStyle}>
        AIG expects Build and Run environments. The Build Environment supports Agent School, framework adapters, knowledge ingestion, training gap analysis, evaluation, certification, and evidence generation. The Run Environment supports Agent Core execution, runtime policy enforcement, LLM Gateway, Mission Memory, human review, challenger review, audit logging, and observability.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-2-b.png" alt="Build / Run Environment Topology" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.2-B — Build / Run Environment Topology</p>
      </div>
      <p style={paragraphStyle}>
        The platform separates build-time certification from runtime execution while connecting both through shared platform services. The Build Environment hosts Agent School, knowledge preparation, evaluation, and certification. Shared Platform Services maintain registries, governance policies, evidence storage, and observability. The Run Environment hosts Agent Core, the LLM Gateway, Mission Memory, HITL, and challenger review. The three Phase 1 POC agents run in isolated POC / LOB-equivalent environments, with runtime evidence flowing back into the evidence store and Agent School for audit, feedback, and re-certification.
      </p>
      <p style={paragraphStyle}>
        Where AIG requires stronger isolation, the architecture can use a multi-account pattern with platform, runtime, data, LOB/function tenant, and security/audit accounts. For Phase 1, the model must demonstrate at least three tenant-isolated or LOB-equivalent environments.
      </p>

      <h3 id="sa-6-2-4" style={subheadingStyle}>6.2.4 Agent School and Agent Core Deployment Pattern</h3>
      <p style={paragraphStyle}>
        Agent School is deployed as AWS-hosted APIs, workflow services, registries, storage layers, and evaluation jobs. The Birthing Engine uses API Gateway and Lambda for intake, DynamoDB for registration records, EventBridge for lifecycle events, and Step Functions for certification orchestration. Framework adapters use Lambda where lightweight and ECS Fargate where containerized execution is required. Knowledge, training, evaluation, certification, and evidence workflows use S3, Glue, Step Functions, Lambda, ECS tasks, DynamoDB, CloudWatch, and approved knowledge/retrieval tooling.
      </p>

      <h3 id="sa-6-2-eval" style={subheadingStyle}>Evaluation Framework</h3>
      <p style={paragraphStyle}>
        The Evaluation Framework receives the candidate agent, capability contract, COE-validated knowledge map, Training Gap Report, guardrail configuration, and approved test scenarios. It evaluates the agent across AIG&apos;s eight required dimensions: Accuracy &amp; Quality, Security, Infrastructure Compliance, Regulatory Compliance, Data Governance, Guardrail Adherence, Capability Governance, and Auditability.
      </p>
      <p style={paragraphStyle}>
        If any required dimension fails, the agent does not receive a certificate. A deficiency report routes the agent into remediation, where the Training Engine may update the Training Gap Report and place the agent into a re-evaluation queue. If the agent passes, scores by dimension and evaluation evidence are published with the certificate and remain queryable for audit and re-certification.
      </p>
      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-2-c.png" alt="Evaluation Framework" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.2-C — Evaluation Framework: Eight-Dimension Certification Gate</p>
      </div>

      <p style={paragraphStyle}>
        Agent Core is deployed as the governed runtime for certified agents. Runtime execution uses Lambda, ECS Fargate, Step Functions, and EventBridge. Capability enforcement uses runtime checks against registries and certificates, policy enforcement points, IAM/resource policies, VPC controls, logs, and immutable evidence stores. The LLM Gateway routes Bedrock calls, enforces approved models, records usage, and attributes cost.
      </p>
      <p style={paragraphStyle}>
        Agent Core includes platform-managed Mission Memory to preserve mission state across agents, tools, Protocol Bridge calls, human review, and challenger review. Retention and access controls follow AIG policy; where an external platform has a more restrictive retention policy, the most restrictive policy applies.
      </p>
      <p style={paragraphStyle}>
        AIG has clarified that AWS Agent Core maturity may vary by component. Capgemini may propose modular supplementation where needed, provided those components preserve certification and governance contracts and do not require platform rebuild as AWS Agent Core matures.
      </p>

      <h3 id="sa-6-2-5" style={subheadingStyle}>6.2.5 Registry, Evidence, Lineage, and Cost</h3>
      <p style={paragraphStyle}>
        The architecture uses a layered storage model: operational registries for runtime lookup, immutable artifacts for evidence, and query/reporting layers for audit and COE operations.
      </p>
      <p style={paragraphStyle}>
        Per-decision lineage is required. The platform will capture the source data, knowledge source version, model invocation, capability call, policy decision, and evidence supporting each agent decision. Per-reasoning-step lineage is desirable where auditable; per-mission lineage is the rollup.
      </p>
      <p style={paragraphStyle}>
        Cost attribution operates at per-agent, per-mission, and per-LOB levels, with monthly and period rollups. Phase 1 cost estimates will separate foundational platform infrastructure costs from incremental costs for the three POC agents at representative load. Basic Phase 1 cost optimization includes caching, prompt compression where quality is not compromised, model right-sizing through the LLM Gateway, throttling, and staged scale-up for batch workloads.
      </p>

      <h3 id="sa-6-2-6" style={subheadingStyle}>6.2.6 Infrastructure Assumptions</h3>
      <p style={paragraphStyle}>
        Final deployment topology will be confirmed during mobilization based on AIG&apos;s approved AWS accounts, regions, VPCs, identity standards, key management, logging and audit standards, approved Bedrock models, AWS pricing assumptions, data classification and retention requirements, and external-platform connectivity patterns.
      </p>

      {/* ─── 6.3 Integration & Interoperability Architecture ─── */}
      <h2 id="sa-6-3" style={headingStyle}>6.3 Integration &amp; Interoperability Architecture</h2>

      <h3 id="sa-6-3-1" style={subheadingStyle}>6.3.1 Integration Objective</h3>
      <p style={paragraphStyle}>
        AIG&apos;s ecosystem will include agents and capabilities built across multiple frameworks and hosted in different runtimes. Some agents will run inside Agent Core as AIG-hosted certified agents. Others may remain externally hosted in Palantir Foundry / AIP, Google Vertex AI, Microsoft Azure / Copilot Studio, SaaS embedded AI products, or custom systems exposed through MCP, A2A, or REST.
      </p>
      <p style={paragraphStyle}>
        AIG requires real-time governed callability, not merely data exchange. External agents participating in missions must be governed at the mission level for capability enforcement, audit trail, lineage, human review, and challenger review.
      </p>
      <p style={paragraphStyle}>
        Agent Core may not control the internal execution of every external platform, but it must control whether, when, how, and under what conditions external agents and capabilities are invoked within AIG-governed missions.
      </p>

      <h3 id="sa-6-3-2" style={subheadingStyle}>6.3.2 Core Interoperability Pattern</h3>
      <p style={paragraphStyle}>Capgemini proposes a governed external capability pattern:</p>
      <ol style={listStyle}>
        <li style={listItemStyle}>External capability is registered.</li>
        <li style={listItemStyle}>External capability contract defines approved use and data exchange.</li>
        <li style={listItemStyle}>Protocol Bridge adapter is configured.</li>
        <li style={listItemStyle}>Calling agent&apos;s certificate permits the external call.</li>
        <li style={listItemStyle}>Agent Core invokes through the Protocol Bridge.</li>
        <li style={listItemStyle}>Request, response, policy decisions, and evidence are captured.</li>
        <li style={listItemStyle}>Human or challenger review is triggered where required.</li>
        <li style={listItemStyle}>Output is accepted, blocked, escalated, or fed back into evaluation.</li>
      </ol>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-3-a.png" alt="External Interoperability Flow" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.3-A — External Interoperability Flow</p>
      </div>
      <p style={paragraphStyle}>
        Externally hosted agents and platform-native capabilities are onboarded as governed external capabilities before participating in AIG missions. Agent School registers and approves the external capability boundary. The External Agent Registry stores approved invocation metadata, ownership, protocol, data exchange, and review requirements. Agent Core invokes external capabilities only through the Protocol Bridge. Palantir Foundry / AIP, Google Vertex AI, Azure / Copilot Studio, MCP, A2A, and REST integrations are governed at the mission level, with Mission Memory, audit evidence, human review, and challenger review remaining under AIG platform control.
      </p>

      <h3 id="sa-6-3-3" style={subheadingStyle}>6.3.3 External Agent Registry and Protocol Bridge</h3>
      <p style={paragraphStyle}>
        The External Agent Registry stores ownership, platform, protocol, endpoint reference, authentication method, approved use cases, approved callers, input/output schema, permitted and prohibited data categories, LOB scope, risk tier, evidence requirements, review requirements, approval status, and revocation status.
      </p>
      <p style={paragraphStyle}>
        Externally hosted agents may not expose full internal execution visibility. Where AIG has sufficient access, the external capability may go through full or equivalent certification. Where internal execution is opaque, Agent School certifies the integration boundary: approved use, invocation rights, data exchange, authentication, evidence, policy constraints, downstream review, and suspension rules.
      </p>
      <p style={paragraphStyle}>
        The Protocol Bridge mediates calls across MCP, A2A, REST, and platform-specific APIs. It normalizes protocols, mediates credentials, validates requests, handles responses, logs evidence, and routes exceptions. If an external agent uses a model not hosted in AWS, the Protocol Bridge still governs the invocation, validates that the model is approved in the Model Registry, and applies the same audit and observability controls.
      </p>

      <h3 id="sa-6-3-4" style={subheadingStyle}>6.3.4 Federated Orchestration and Mission Memory</h3>
      <p style={paragraphStyle}>
        Federated Orchestration allows missions to span AIG-hosted agents, knowledge services, internal systems, externally hosted agents, human reviewers, and challenger review while remaining governed end-to-end.
      </p>
      <p style={paragraphStyle}>
        Federated missions use platform-managed Mission Memory so mission state persists across Agent Core, Protocol Bridge calls, external agents, human review, and challenger review. Mission Memory provides continuity while respecting AIG retention, privacy, and external-platform constraints.
      </p>

      <h3 id="sa-6-3-5" style={subheadingStyle}>6.3.5 Palantir, Vertex, Copilot Studio, and SaaS Agents</h3>
      <p style={paragraphStyle}>
        AIG identifies Palantir Foundry / AIP integration as a critical POC requirement. Capgemini will register the relevant Palantir capability, define its external capability contract, configure the Protocol Bridge adapter, invoke it within a governed mission, capture request and response evidence, apply review controls, and preserve the invocation in the mission audit trail.
      </p>
      <p style={paragraphStyle}>
        The same external capability pattern applies to Google Vertex AI and Microsoft Azure / Copilot Studio. SaaS embedded agents such as Microsoft 365 Copilot, ServiceNow Now Assist, Snowflake Cortex, and Duck Creek AI are not Phase 1 POC scope, but the interoperability architecture is designed to support governing them during scale-out.
      </p>

      <h3 id="sa-6-3-6" style={subheadingStyle}>6.3.6 Phase 1 Demonstration and Assumptions</h3>
      <p style={paragraphStyle}>
        Phase 1 must demonstrate that at least one external platform agent is registered, called, and governed within a mission. AIG specifically requires the Protocol Bridge and External Agent Registry to demonstrate connectivity with Palantir Foundry / AIP agents.
      </p>
      <p style={paragraphStyle}>
        During mobilization, Capgemini will confirm the target Palantir capability, invocation method, authentication model, permitted data exchange, logging requirements, network boundaries, Vertex AI and Azure / Copilot Studio expectations, approved MCP / A2A / REST endpoints, external platform owners, and review controls.
      </p>

      {/* ─── 6.4 Security & Governance Architecture ─── */}
      <h2 id="sa-6-4" style={headingStyle}>6.4 Security &amp; Governance Architecture</h2>

      <h3 id="sa-6-4-1" style={subheadingStyle}>6.4.1 Security and Governance Objective</h3>
      <p style={paragraphStyle}>
        AIG&apos;s Agentic Platform must make governance enforceable. Policy documents and manual reviews are not sufficient for autonomous and semi-autonomous agents. Governance must be embedded into the agent lifecycle, runtime path, data access model, model access layer, audit trail, and re-certification process.
      </p>
      <p style={paragraphStyle}>Capgemini&apos;s architecture implements governance through four control points:</p>
      <ul style={listStyle}>
        <li style={listItemStyle}>policy definition in GOVERN;</li>
        <li style={listItemStyle}>policy attachment in Agent School;</li>
        <li style={listItemStyle}>policy enforcement in Agent Core and the Data Layer;</li>
        <li style={listItemStyle}>policy evidence in immutable audit records.</li>
      </ul>
      <p style={paragraphStyle}>
        AIG has existing enterprise assets across risk frameworks, data classification, model risk management, regulatory compliance, and Responsible AI. Capgemini will align with these assets rather than replace them. Phase 1 will operationalize the platform-specific governance assets needed for agent onboarding, certification, runtime controls, Compliance Standards Library, Guardrail Engine, and Agent Core procedures.
      </p>

      <h3 id="sa-6-4-2" style={subheadingStyle}>6.4.2 Governance Control Flow</h3>
      <p style={paragraphStyle}>
        GOVERN supplies compliance rules, responsible AI controls, approval requirements, guardrails, escalation logic, and certificate suspension / revocation logic. Agent School attaches these controls through capability contracts, guardrails, evaluation, and certification. Agent Core and the Data Layer enforce them at runtime. Audit and evidence stores preserve the record of policy outcomes.
      </p>
      <p style={paragraphStyle}>
        AIG&apos;s compliance rules may begin in human-readable form. Phase 1 includes translating approved human-readable rules into machine-enforceable guardrails and evaluation criteria. AIG / COE / Legal / Compliance will author and approve rules; Capgemini will implement the platform pattern that applies them during certification and runtime.
      </p>
      <p style={paragraphStyle}>
        Relevant policy inputs may include NAIC Model Bulletin on AI, NY DFS guidance, SR 11-7 model risk management, EU AI Act, UK AI guidance, GDPR, UK GDPR, US state privacy laws, and AIG internal standards.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-4-a.png" alt="Security & Governance Control Flow" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.4-A — Security &amp; Governance Control Flow</p>
      </div>
      <p style={paragraphStyle}>
        Governance is embedded into both build-time certification and runtime execution. GOVERN defines policies, compliance rules, Responsible AI controls, approvals, and escalation requirements. Agent School attaches those controls through capability contracts, guardrails, evaluation, and certification. Agent Core validates certificates and enforces approved calls at runtime. The Data Layer supplies access, classification, LOB isolation, and decision lineage controls. Runtime decisions, human review, challenger review, policy outcomes, and lineage records are preserved as immutable audit evidence and can trigger re-certification through Agent School.
      </p>

      <h3 id="sa-6-4-3" style={subheadingStyle}>6.4.3 Build-Time and Runtime Enforcement</h3>
      <p style={paragraphStyle}>
        Build-time compliance enforcement occurs in Agent School before an agent is allowed to run. Agent School enforces governance through capability contracts, compliance standards, guardrails, data access approval, knowledge governance, training data governance, eight-dimension evaluation, and certification. A candidate agent that fails a required governance dimension does not receive a certificate and cannot enter Agent Core.
      </p>
      <p style={paragraphStyle}>
        Runtime compliance enforcement occurs in Agent Core and the Data Layer. Agent Core validates the active certificate and capability contract before execution. During runtime, it enforces approved calls, routes model access through the LLM Gateway, invokes human or challenger review where required, and records audit evidence. Agents do not directly call tools, APIs, systems of record, models, data sources, or external agents outside approved paths.
      </p>

      <h3 id="sa-6-4-4" style={subheadingStyle}>6.4.4 Data Isolation, Lineage, and Auditability</h3>
      <p style={paragraphStyle}>
        The Data Layer enforces least privilege by agent, LOB isolation by default, classification-aware access, and runtime enforcement of data permissions. Cross-LOB access must require explicit governed permission and be visible in the audit trail.
      </p>
      <p style={paragraphStyle}>
        AIG has existing enterprise data classification, lineage, and catalog tooling. The platform will align to those assets rather than create a duplicate taxonomy. Sub-tenancy must be supported where needed by region, product line, legal entity, or program, with nested tenant scoping declared at certification.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-4-b.png" alt="Data Isolation, Lineage, and Auditability" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.4-B — Data Isolation, Lineage, and Auditability</p>
      </div>
      <p style={paragraphStyle}>
        Data governance begins with approved sources, including knowledge sources, training data, and systems of record. Data assets are classified, approved by data owners, scoped by LOB or tenant, and governed by retention rules before they are referenced in a capability contract or certificate. At runtime, Agent Core checks the agent&apos;s approved data access before allowing use. Each decision is linked to the source data, contract, certificate, access policy decision, and runtime evidence. The immutable audit trail supports regulatory query response by showing what data led to a specific agent decision and whether access was approved.
      </p>
      <p style={paragraphStyle}>
        The audit trail captures agent identity, version, active certificate, capability contract, mission ID, data accessed, knowledge source versions, model calls, tool/API/external calls, policy checks, blocked decisions, challenger flags, human decisions, outputs, errors, and re-certification triggers. Retention must be configurable by data type and jurisdiction, with multi-year retention as the working assumption.
      </p>

      <h3 id="sa-6-4-5" style={subheadingStyle}>6.4.5 Responsible AI and Human Governance</h3>
      <p style={paragraphStyle}>
        Responsible AI controls include approved use cases, prohibited uses, bias and fairness considerations, explainability, transparency, evidence requirements, confidence thresholds, human oversight, accountability, privacy, ethics review, escalation rules, incident triggers, output constraints, and model access restrictions.
      </p>
      <p style={paragraphStyle}>
        The AI COE owns platform-side operationalization. Substantive policy ownership remains with Compliance, Legal, Risk, and LOBs.
      </p>
      <p style={paragraphStyle}>
        The platform implements governed autonomy. Human review may be required when confidence is below threshold, output is high-risk, policy requires approval, data sensitivity is elevated, challenger review flags an issue, or the capability contract requires human approval. Human decisions are captured as audit evidence and may trigger feedback or re-certification.
      </p>

      <h3 id="sa-6-4-6" style={subheadingStyle}>6.4.6 Challenger Agent Governance</h3>
      <p style={paragraphStyle}>
        The Challenger Agent is implemented as a certified review capability within Agent Core.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-4-c.png" alt="Challenger Review Pattern" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.4-C — Challenger Review Pattern</p>
      </div>
      <p style={paragraphStyle}>
        The Challenger Agent is implemented as a certified Agent Core capability. Agent Core determines whether challenger review is required based on the primary agent&apos;s capability contract, risk tier, confidence score, mission type, or policy rules. The challenger reviews the proposed output or action against mission context, approved knowledge, applicable rules, evidence, and capability boundaries. It may pass the output, flag an issue, or route the result to human review. Challenger findings, human decisions, and downstream outcomes are captured as audit evidence and may trigger feedback or re-certification.
      </p>
      <p style={paragraphStyle}>
        It provides independent review of primary-agent outputs or proposed actions when required by the primary agent&apos;s capability contract, risk tier, confidence score, mission type, or policy rules. It evaluates outputs against mission context, approved knowledge, capability boundaries, evidence, and applicable rules. Hallucination detection, consistency checks, evidence-gap detection, policy-conflict detection, and escalation recommendations are in scope.
      </p>
      <p style={paragraphStyle}>
        The challenger itself is certified through Agent School and has its own capability contract. It does not replace human accountability. Phase 1 proves the challenger pattern required by AIG; domain-specific challengers can expand over time.
      </p>

      <h3 id="sa-6-4-7" style={subheadingStyle}>6.4.7 Governance Decision Rights</h3>
      <p style={paragraphStyle}>
        Capgemini will implement and operate the workflow with AIG, but AIG control owners retain approval authority over policy, data, security, compliance, Responsible AI, and production admission.
      </p>
      <p style={paragraphStyle}>
        The AI COE owns certification standards, certificate issuance and revocation, platform-level policy, runtime intervention / kill switch, platform health, and final authority on rule conflicts. LOBs own agent-specific business rules, exception approvals within authority, and final authority on business outcomes. A COE-specific RACI will be developed as a Phase 1 deliverable.
      </p>

      <h3 id="sa-6-4-8" style={subheadingStyle}>6.4.8 Phase 1 Governance Demonstration</h3>
      <p style={paragraphStyle}>
        Phase 1 will demonstrate operational governance: all three POC agents evaluated against enterprise and LOB-specific rules; no certificate issued with guardrail breach; adversarial and boundary-case testing; three isolated environments; unapproved capability call blocked and logged; challenger flag raised and acted on; human correction with reasoning trail; every action logged; regulatory query answered from platform records; human correction traced into the training queue; and re-certification policy agreed with the COE.
      </p>

      {/* ─── 6.5 Scalability & Performance Architecture ─── */}
      <h2 id="sa-6-5" style={headingStyle}>6.5 Scalability &amp; Performance Architecture</h2>

      <h3 id="sa-6-5-1" style={subheadingStyle}>6.5.1 Scalability Objective</h3>
      <p style={paragraphStyle}>
        AIG requires an architecture that scales from the three Phase 1 POC agents to enterprise-wide deployment across LOBs and corporate functions without requiring a platform rebuild.
      </p>
      <p style={paragraphStyle}>
        Capgemini&apos;s architecture is designed so Phase 1 becomes the enterprise platform foundation. Scale-out should require configuration, onboarding, capacity scaling, additional policies, additional knowledge sources, additional adapters, additional tenants, and additional certified capabilities — not redesign of the core platform.
      </p>

      <div style={figureStyle}>
        <ZoomableImage src="/catalog/sa-fig-6-5-a.png" alt="Scale-Out Without Platform Rebuild" style={{ maxWidth: "100%", height: "auto" }} />
        <p style={figureCaptionStyle}>Figure 6.5-A — Scale-Out Without Platform Rebuild</p>
      </div>
      <p style={paragraphStyle}>
        Phase 1 establishes the production platform foundation: three POC agents, three frameworks, three data profiles, and a repeatable LOB onboarding playbook. Enterprise scale-out extends the same stable platform core — Agent School, Agent Core, GOVERN, Data Layer, EVOLVE, registries, audit, and observability — by adding more agents, LOBs, knowledge sources, policies, external platforms, reusable patterns, and runtime capacity. The platform scales through configuration, onboarding, reusable certified assets, and elastic infrastructure rather than core platform redesign.
      </p>

      <h3 id="sa-6-5-2" style={subheadingStyle}>6.5.2 No Platform Rebuild Pattern</h3>
      <p style={paragraphStyle}>
        The same core architecture remains in place as the platform scales: Agent School, Agent Core, GOVERN, Data Layer, EVOLVE, registries, certification model, capability contracts, runtime enforcement, audit, observability, and interoperability.
      </p>
      <p style={paragraphStyle}>
        As AIG scales, the platform expands through additional agents, frameworks, LOBs, tenant environments, knowledge sources, policies, guardrails, evaluation scenarios, external capabilities, skills, orchestration patterns, runtime capacity, dashboards, and reporting views.
      </p>
      <p style={paragraphStyle}>
        Agents do not need to be rewritten into a single development framework before entering Agent School, but they must satisfy certification requirements. Agents that fail those requirements may need remediation, interface changes, control additions, or rebuild before re-submission.
      </p>

      <h3 id="sa-6-5-3" style={subheadingStyle}>6.5.3 Technical and Operational Scaling</h3>
      <p style={paragraphStyle}>
        The platform scales technically through AWS-native managed services: Lambda for event-driven workloads, ECS Fargate for containerized agents, Step Functions and Distributed Map for orchestration, Glue for data and batch work, S3 for storage, DynamoDB for registries, CloudWatch / CloudTrail for observability and audit, and cost attribution through AWS and LLM Gateway usage records.
      </p>
      <p style={paragraphStyle}>
        The platform scales operationally through repeatable Agent School gates, standard capability contracts, registry-driven discovery, reusable evaluation scenarios, reusable prompt templates, reusable guardrails, Skill Library, Orchestration Library, onboarding playbooks, evidence artifacts, dashboards, and COE decision rights.
      </p>
      <p style={paragraphStyle}>
        The operating model supports self-service onboarding for low-risk agents, COE-assisted onboarding for medium-complexity use cases, and collaborative build/run support for high-risk or complex agents.
      </p>

      <h3 id="sa-6-5-4" style={subheadingStyle}>6.5.4 Multi-Tenant, LOB, and Data Scaling</h3>
      <p style={paragraphStyle}>
        LOB and tenant isolation are supported through account or environment separation where required, IAM boundaries, KMS separation where required, VPC and subnet boundaries, S3 isolation, DynamoDB partitioning, data classification policies, runtime enforcement, and audit tagging.
      </p>
      <p style={paragraphStyle}>
        LOB onboarding should treat data residency, classification rules, LOB-specific regulatory rules, approval workflows, and sub-tenant isolation as configurable inputs wherever possible, rather than bespoke code per LOB.
      </p>
      <p style={paragraphStyle}>
        As knowledge sources, training datasets, data owners, classifications, and refresh events grow, the Data Layer scales through governed source registration, knowledge map versioning, refresh triggers, training data provenance, source-to-certificate linkage, and decision-level lineage.
      </p>

      <h3 id="sa-6-5-5" style={subheadingStyle}>6.5.5 Reuse, Performance Controls, and Roadmap</h3>
      <p style={paragraphStyle}>
        The platform becomes more valuable as more agents pass through Agent School and Agent Core. Reusable assets include certified skills, orchestration patterns, prompt templates, guardrail configurations, evaluation scenarios, knowledge maps, connectors, external capability contracts, human review patterns, challenger review patterns, dashboards, and lineage patterns.
      </p>
      <p style={paragraphStyle}>
        Some reusable assets may seed in Phase 1 and mature during scale-out. Skill and Orchestration Libraries should be operational enough to demonstrate reuse patterns in Phase 1, while expanding in depth, coverage, and self-service maturity as more LOBs are onboarded.
      </p>
      <p style={paragraphStyle}>
        Performance controls include runtime timeouts, retries, rate limits, model-call monitoring, cost gates, throttling, staged scale-up, replay and backfill patterns, idempotency, fallback behavior where approved, and observability for latency, failures, confidence, and throughput.
      </p>
      <p style={paragraphStyle}>
        Phase 2 hardens and extends the same platform foundation. Phase 3 expands across LOBs and corporate functions. Low-code / no-code authoring is not required in Phase 1 but should remain an architectural placeholder for post-Phase 1 maturity.
      </p>
      <p style={paragraphStyle}>
        Scale-out planning should support low-, medium-, and high-complexity onboarding tiers based on agent count, integrations, data sensitivity, external platform involvement, usage volume, regulatory complexity, and LOB workflow complexity. AIG&apos;s working target is COE-led LOB onboarding within weeks rather than months once the playbook and reusable assets mature.
      </p>

      {/* ─── 6.6 Architecture Decision Records ─── */}
      <h2 id="sa-6-6" style={headingStyle}>6.6 Architecture Decision Records</h2>
      <p style={paragraphStyle}>
        AIG requires key architectural decisions, alternatives considered, and rationale. The following ADRs summarize the principal design choices behind Capgemini&apos;s proposed architecture.
      </p>

      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-01</p>
        <p style={adrTextStyle}>
          <strong>Implement AIG&apos;s required pillars as an integrated control loop.</strong> Decision: implement BUILD, RUN, GOVERN, EVOLVE, and the Data Layer as one closed-loop architecture. Rationale: AIG&apos;s risk is fragmentation; certification, runtime enforcement, governance, data controls, audit, and re-certification must operate as one lifecycle.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-02</p>
        <p style={adrTextStyle}>
          <strong>Use capability contracts as the unit of governance.</strong> Decision: use versioned capability contracts to define approved mission, data access, tools, policies, telemetry, human oversight, and re-certification triggers. Rationale: contracts create the structured control object Agent School can evaluate and Agent Core can enforce.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-03</p>
        <p style={adrTextStyle}>
          <strong>Separate contract, certificate, registry, and evidence records.</strong> Decision: maintain distinct but linked records. Rationale: separation improves lifecycle control, runtime lookup, revocation, auditability, and re-certification.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-04</p>
        <p style={adrTextStyle}>
          <strong>Implement Agent School as progressive certification gates.</strong> Decision: use validation gates rather than a single final evaluation. Rationale: progressive gates catch incomplete intake, prohibited missions, inappropriate data access, missing telemetry, guardrail gaps, and policy conflicts earlier.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-05</p>
        <p style={adrTextStyle}>
          <strong>Use Agent Core as runtime enforcement, not only hosting.</strong> Decision: Agent Core validates certificates, mediates governed calls, blocks and logs unapproved calls, routes model access, invokes challenger/HITL review, and preserves audit records. Rationale: runtime governance must exist outside the agent.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-06</p>
        <p style={adrTextStyle}>
          <strong>Use AIG&apos;s AWS landing zone and enterprise tooling as the deployment foundation.</strong> Decision: deploy platform services within AIG&apos;s approved AWS landing zone and tooling standards. Rationale: AIG will provide networking, IAM, logging, monitoring, CI/CD, IaC, and security baselines.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-07</p>
        <p style={adrTextStyle}>
          <strong>Use workload-specific AWS execution patterns.</strong> Decision: use Lambda for event-driven work, ECS Fargate for containers, Step Functions for orchestration, and Glue for data/batch processing. Rationale: agent workloads differ; workload-specific managed services improve scalability, cost control, reliability, and operational fit.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-08</p>
        <p style={adrTextStyle}>
          <strong>Treat externally hosted agents as approved external capabilities.</strong> Decision: register externally hosted agents and platform-native functions as governed external capabilities. Rationale: AIG needs interoperability without unmanaged side channels.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-09</p>
        <p style={adrTextStyle}>
          <strong>Govern external agents at mission level.</strong> Decision: apply mission-level governance to external agents even where internal guardrail embedding varies. Rationale: AIG requires real-time governed callability, audit trail, lineage, HITL, and challenger review.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-10</p>
        <p style={adrTextStyle}>
          <strong>Use platform-managed Mission Memory.</strong> Decision: use Mission Memory for governed missions spanning Agent Core, Protocol Bridge, external agents, HITL, and challenger review. Rationale: AIG requires mission state across the Protocol Bridge and external platforms, with the most restrictive retention policy applying.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-11</p>
        <p style={adrTextStyle}>
          <strong>Store certification and audit artifacts immutably.</strong> Decision: store certificates, evaluation evidence, audit artifacts, and key lineage records immutably and encrypted, with operational registry records for lookup. Rationale: AIG requires regulator-ready, queryable evidence.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-12</p>
        <p style={adrTextStyle}>
          <strong>Use lifecycle re-certification triggered by runtime and governance events.</strong> Decision: treat certification as lifecycle governance. Rationale: agents, models, data, prompts, tools, workflows, and policies change.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-13</p>
        <p style={adrTextStyle}>
          <strong>Use governed reuse rather than uncontrolled copying.</strong> Decision: publish reusable skills, orchestration patterns, prompts, connectors, and certified components through governed registries and libraries. Rationale: reuse reduces cost and risk only if governed, versioned, and tied to approved-use boundaries.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-14</p>
        <p style={adrTextStyle}>
          <strong>Implement challenger review as a certified reusable Agent Core capability.</strong> Decision: implement AIG&apos;s challenger function as a certified reusable capability within Agent Core. Rationale: this supports consistent review, auditability, human escalation, and domain-specific expansion.
        </p>
      </div>
      <div style={adrCardStyle}>
        <p style={adrLabelStyle}>ADR-15</p>
        <p style={adrTextStyle}>
          <strong>Configure LOB onboarding rather than bespoke LOB code.</strong> Decision: treat LOB-specific rules, residency, sub-tenancy, approval workflows, classification constraints, and regulatory requirements as configuration wherever possible. Rationale: AIG expects COE-led LOB onboarding within weeks rather than months once the playbook matures.
        </p>
      </div>
    </div>
  );
}

const sectionHeading: React.CSSProperties = {
  fontSize: 13, fontWeight: 700, color: CAP.textMuted, textTransform: "uppercase", letterSpacing: "0.08em", marginBottom: 10,
};

const thStyle: React.CSSProperties = {
  padding: "11px 14px", textAlign: "left", fontWeight: 700, color: "#fff", fontSize: 12, textTransform: "uppercase", letterSpacing: "0.04em", borderBottom: "none",
};

const tdStyle: React.CSSProperties = {
  padding: "10px 14px", color: CAP.textSecondary, verticalAlign: "top",
};

function selectionToHash(sel: Selection): string {
  switch (sel.kind) {
    case "pillar": return `#/pillar/${sel.pillarId}`;
    case "agent": return `#/agent/${sel.agentId}`;
    case "aig": return "#/aig";
    case "blueprint": return "#/blueprint";
    case "name-registry": return "#/registry";
    case "executive-summary": return "#/executive-summary";
    case "solution-architecture": return "#/solution-architecture";
  }
}

function hashToSelection(hash: string): Selection {
  const h = hash.replace(/^#\/?/, "");
  if (!h) return { kind: "executive-summary" };
  const parts = h.split("/");
  switch (parts[0]) {
    case "pillar": return parts[1] ? { kind: "pillar", pillarId: parts[1] } : { kind: "executive-summary" };
    case "agent": return parts[1] ? { kind: "agent", agentId: parts[1] } : { kind: "executive-summary" };
    case "aig": return { kind: "aig" };
    case "blueprint": return { kind: "blueprint" };
    case "registry": return { kind: "name-registry" };
    case "executive-summary": return { kind: "executive-summary" };
    case "solution-architecture": return { kind: "solution-architecture" };
    default: return { kind: "executive-summary" };
  }
}

export default function CatalogPage() {
  const [selection, setSelection] = useState<Selection>({ kind: "executive-summary" });
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [isMobile, setIsMobile] = useState(false);
  const mainRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const check = () => {
      const mobile = window.innerWidth <= 768;
      setIsMobile(mobile);
      if (mobile) setSidebarOpen(false);
    };
    check();
    window.addEventListener("resize", check);
    return () => window.removeEventListener("resize", check);
  }, []);

  useEffect(() => {
    setSelection(hashToSelection(window.location.hash));
    const onHashChange = () => setSelection(hashToSelection(window.location.hash));
    window.addEventListener("hashchange", onHashChange);
    return () => window.removeEventListener("hashchange", onHashChange);
  }, []);

  useEffect(() => { mainRef.current?.scrollTo(0, 0); }, [selection]);

  const onSelect = useCallback((sel: Selection) => {
    const hash = selectionToHash(sel);
    window.history.pushState(null, "", `/catalog${hash}`);
    setSelection(sel);
    if (isMobile) setSidebarOpen(false);
  }, [isMobile]);

  const scrollToSection = useCallback((sel: Selection, sectionId: string) => {
    onSelect(sel);
    setTimeout(() => {
      const el = document.getElementById(sectionId);
      if (el && mainRef.current) {
        const top = el.offsetTop - mainRef.current.offsetTop;
        mainRef.current.scrollTo({ top, behavior: "smooth" });
      }
    }, 50);
  }, [onSelect]);

  const isActive = (sel: Selection) => {
    if (sel.kind === selection.kind) {
      if (sel.kind === "aig") return true;
      if (sel.kind === "blueprint") return true;
      if (sel.kind === "name-registry") return true;
      if (sel.kind === "executive-summary") return true;
      if (sel.kind === "solution-architecture") return true;
      if (sel.kind === "pillar" && selection.kind === "pillar" && sel.pillarId === selection.pillarId) return true;
      if (sel.kind === "agent" && selection.kind === "agent" && sel.agentId === selection.agentId) return true;
    }
    return false;
  };

  let mainContent: ReactNode;
  switch (selection.kind) {
    case "pillar": {
      const pillar = PILLARS.find((p) => p.id === selection.pillarId);
      mainContent = pillar ? <PillarPanel pillar={pillar} onSelect={onSelect} /> : <ExecutiveSummaryPanel />;
      break;
    }
    case "agent": {
      const agent = ALL_AGENTS.find((a) => a.id === selection.agentId);
      mainContent = agent ? <AgentPanel agent={agent} onSelect={onSelect} /> : <ExecutiveSummaryPanel />;
      break;
    }
    case "aig":
      mainContent = <AigMappingPanel onSelect={onSelect} />;
      break;
    case "blueprint":
      mainContent = <BlueprintDecompositionPanel onSelect={onSelect} isMobile={isMobile} />;
      break;
    case "name-registry":
      mainContent = <NameRegistryPanel onSelect={onSelect} />;
      break;
    case "executive-summary":
      mainContent = <ExecutiveSummaryPanel />;
      break;
    case "solution-architecture":
      mainContent = <SolutionArchitecturePanel />;
      break;
  }

  return (
    <div style={{ display: "flex", minHeight: "100vh", background: CAP.bg }}>
      {isMobile && !sidebarOpen && (
        <button
          onClick={() => setSidebarOpen(true)}
          aria-label="Open menu"
          style={{ position: "fixed", top: 14, left: 14, zIndex: 200, width: 40, height: 40, borderRadius: 8, border: `1px solid ${CAP.border}`, background: "#fff", color: CAP.navy, fontSize: 18, cursor: "pointer", boxShadow: "0 2px 8px rgba(0,0,0,0.1)", display: "flex", alignItems: "center", justifyContent: "center" }}
        >
          ☰
        </button>
      )}

      {isMobile && sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 49, transition: "opacity 0.2s" }}
        />
      )}

      <aside
        style={{
          width: 300, minWidth: 300, maxWidth: 300, background: CAP.navy, height: "100vh",
          position: isMobile ? "fixed" : "sticky", top: 0,
          display: sidebarOpen ? "flex" : "none",
          flexDirection: "column",
          flexShrink: 0, zIndex: isMobile ? 50 : 1,
          ...(isMobile ? { boxShadow: "4px 0 24px rgba(0,0,0,0.25)" } : {}),
        }}
      >
        <div style={{ padding: "22px 16px 14px", borderBottom: "1px solid rgba(255,255,255,0.08)", display: "flex", alignItems: "flex-start", justifyContent: "space-between" }}>
          <div>
            <h2 style={{ fontSize: 17, fontWeight: 800, color: "#fff", margin: 0, letterSpacing: "-0.01em" }}>Agent Capability Mesh</h2>
            <p style={{ fontSize: 12, color: "rgba(255,255,255,0.45)", margin: "4px 0 0" }}>
              {PILLARS.filter((p) => p.agents.length > 0).length} pillars &middot; {ALL_AGENTS.length} agents
            </p>
          </div>
          {isMobile && (
            <button
              onClick={() => setSidebarOpen(false)}
              aria-label="Close menu"
              style={{ background: "none", border: "none", color: "rgba(255,255,255,0.5)", fontSize: 20, cursor: "pointer", padding: "2px 4px", lineHeight: 1 }}
            >
              ✕
            </button>
          )}
        </div>

        <div style={{ padding: "8px 0", flex: 1, overflowY: "auto" }}>
          <SidebarSection
            title="Executive Summary"
            active={isActive({ kind: "executive-summary" })}
            onTitleClick={() => onSelect({ kind: "executive-summary" })}
            defaultOpen={false}
          >
            <SidebarItem label="Understanding AIG's Need" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-understanding")} indent={1} />
            <SidebarItem label="Capgemini's Approach" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-approach")} indent={1} />
            <SidebarItem label="Platform Controls Risk" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-risk")} indent={1} />
            <SidebarItem label="What Phase 1 Will Prove" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-phase1")} indent={1} />
            <SidebarItem label="Path to Enterprise Scale" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-scale")} indent={1} />
            <SidebarItem label="Why Capgemini" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-why")} indent={1} />
            <SidebarItem label="Compliance Matrix" active={false} onClick={() => scrollToSection({ kind: "executive-summary" }, "es-compliance")} indent={1} />
          </SidebarSection>
          <SidebarSection
            title="Solution Architecture"
            active={isActive({ kind: "solution-architecture" })}
            onTitleClick={() => onSelect({ kind: "solution-architecture" })}
            defaultOpen={false}
          >
            <SidebarSection title="6.1 End-to-End Platform" active={false} onTitleClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1")} defaultOpen={false} indent={1}>
              <SidebarItem label="6.1.1 Architecture Objective" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-1")} indent={2} />
              <SidebarItem label="6.1.2 Core Principles" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-2")} indent={2} />
              <SidebarItem label="6.1.3 Platform Layers" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3")} indent={2} />
              <SidebarItem label="6.1.3.1 BUILD" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3-1")} indent={3} />
              <SidebarItem label="6.1.3.2 RUN" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3-2")} indent={3} />
              <SidebarItem label="6.1.3.3 GOVERN" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3-3")} indent={3} />
              <SidebarItem label="6.1.3.4 DATA LAYER" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3-4")} indent={3} />
              <SidebarItem label="6.1.3.5 EVOLVE" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3-5")} indent={3} />
              <SidebarItem label="6.1.3.6 INTEROP" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-3-6")} indent={3} />
              <SidebarItem label="6.1.4 Contract & Registry" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-4")} indent={2} />
              <SidebarItem label="6.1.5 Agent Lifecycle" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-5")} indent={2} />
              <SidebarItem label="6.1.6 Phase 1 POC" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-6")} indent={2} />
              <SidebarItem label="Framework Adapter Layer" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-fal")} indent={2} />
              <SidebarItem label="6.1.7 Cap Agent Assets" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-1-7")} indent={2} />
            </SidebarSection>
            <SidebarSection title="6.2 AWS Infrastructure" active={false} onTitleClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2")} defaultOpen={false} indent={1}>
              <SidebarItem label="6.2.1 AWS Objective" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-1")} indent={2} />
              <SidebarItem label="6.2.2 Service Patterns" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-2")} indent={2} />
              <SidebarItem label="6.2.3 Build/Run Topology" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-3")} indent={2} />
              <SidebarItem label="6.2.4 Deployment Pattern" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-4")} indent={2} />
              <SidebarItem label="Evaluation Framework" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-eval")} indent={2} />
              <SidebarItem label="6.2.5 Registry & Evidence" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-5")} indent={2} />
              <SidebarItem label="6.2.6 Infra Assumptions" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-2-6")} indent={2} />
            </SidebarSection>
            <SidebarSection title="6.3 Integration & Interop" active={false} onTitleClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3")} defaultOpen={false} indent={1}>
              <SidebarItem label="6.3.1 Integration Objective" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3-1")} indent={2} />
              <SidebarItem label="6.3.2 Interop Pattern" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3-2")} indent={2} />
              <SidebarItem label="6.3.3 Registry & Bridge" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3-3")} indent={2} />
              <SidebarItem label="6.3.4 Fed. Orchestration" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3-4")} indent={2} />
              <SidebarItem label="6.3.5 Palantir / Vertex / SaaS" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3-5")} indent={2} />
              <SidebarItem label="6.3.6 Phase 1 Demo" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-3-6")} indent={2} />
            </SidebarSection>
            <SidebarSection title="6.4 Security & Governance" active={false} onTitleClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4")} defaultOpen={false} indent={1}>
              <SidebarItem label="6.4.1 Security Objective" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-1")} indent={2} />
              <SidebarItem label="6.4.2 Governance Flow" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-2")} indent={2} />
              <SidebarItem label="6.4.3 Build/Runtime Enforce" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-3")} indent={2} />
              <SidebarItem label="6.4.4 Data & Lineage" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-4")} indent={2} />
              <SidebarItem label="6.4.5 Responsible AI" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-5")} indent={2} />
              <SidebarItem label="6.4.6 Challenger Gov." active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-6")} indent={2} />
              <SidebarItem label="6.4.7 Decision Rights" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-7")} indent={2} />
              <SidebarItem label="6.4.8 Phase 1 Gov. Demo" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-4-8")} indent={2} />
            </SidebarSection>
            <SidebarSection title="6.5 Scalability & Perf" active={false} onTitleClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-5")} defaultOpen={false} indent={1}>
              <SidebarItem label="6.5.1 Scalability Objective" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-5-1")} indent={2} />
              <SidebarItem label="6.5.2 No Rebuild Pattern" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-5-2")} indent={2} />
              <SidebarItem label="6.5.3 Tech & Ops Scaling" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-5-3")} indent={2} />
              <SidebarItem label="6.5.4 Multi-Tenant & LOB" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-5-4")} indent={2} />
              <SidebarItem label="6.5.5 Reuse & Roadmap" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-5-5")} indent={2} />
            </SidebarSection>
            <SidebarItem label="6.6 Decision Records" active={false} onClick={() => scrollToSection({ kind: "solution-architecture" }, "sa-6-6")} indent={1} />
            <SidebarItem label="Agent Registry" active={isActive({ kind: "name-registry" })} onClick={() => onSelect({ kind: "name-registry" })} indent={1} />
            <SidebarItem label="AIG Mapping" active={isActive({ kind: "aig" })} onClick={() => onSelect({ kind: "aig" })} indent={1} />
            <SidebarSection
              title="Blueprint Decomposition"
              active={isActive({ kind: "blueprint" })}
              onTitleClick={() => onSelect({ kind: "blueprint" })}
              defaultOpen={false}
              indent={1}
            >
              {BLUEPRINT_PILLARS.map((bpName) => {
                const pillar = PILLARS.find((p) => p.name === bpName);
                if (pillar && pillar.agents.length > 0) {
                  return (
                    <SidebarSection
                      key={pillar.id}
                      title={`${pillar.name} (${pillar.agents.length})`}
                      active={isActive({ kind: "pillar", pillarId: pillar.id })}
                      onTitleClick={() => scrollToSection({ kind: "blueprint" }, `bp-${bpName}`)}
                      defaultOpen={false}
                      indent={2}
                    >
                      {pillar.agents.map((agent) => (
                        <SidebarItem
                          key={agent.id}
                          label={agent.name}
                          active={isActive({ kind: "agent", agentId: agent.id })}
                          onClick={() => onSelect({ kind: "agent", agentId: agent.id })}
                          indent={3}
                        />
                      ))}
                    </SidebarSection>
                  );
                }
                const mappingAgents = Array.from(new Set(
                  AIG_MAPPING_TABLE
                    .filter((r) => r.pillar === bpName)
                    .flatMap((r) => r.candidateAgents.split(";").map((s) => s.trim()).filter(Boolean))
                ));
                const resolvedAgents = mappingAgents
                  .map((n) => ALL_AGENTS.find((a) => a.name === n))
                  .filter((a): a is Agent => !!a);
                if (resolvedAgents.length === 0) return null;
                return (
                  <SidebarSection
                    key={bpName}
                    title={`${bpName} (${resolvedAgents.length})`}
                    active={false}
                    onTitleClick={() => scrollToSection({ kind: "blueprint" }, `bp-${bpName}`)}
                    defaultOpen={false}
                    indent={2}
                  >
                    {resolvedAgents.map((agent) => (
                      <SidebarItem
                        key={agent.id}
                        label={agent.name}
                        active={isActive({ kind: "agent", agentId: agent.id })}
                        onClick={() => onSelect({ kind: "agent", agentId: agent.id })}
                        indent={3}
                      />
                    ))}
                  </SidebarSection>
                );
              })}
            </SidebarSection>
          </SidebarSection>
        </div>

        <div style={{ padding: "12px 16px", borderTop: "1px solid rgba(255,255,255,0.08)", flexShrink: 0 }}>
          <button
            onClick={async () => {
              await fetch("/api/logout", { method: "POST" });
              window.location.href = "/login";
            }}
            style={{
              display: "block",
              width: "100%",
              padding: "8px 0",
              background: "none",
              border: "1px solid rgba(255,255,255,0.15)",
              borderRadius: 6,
              color: "rgba(255,255,255,0.5)",
              fontSize: 12,
              cursor: "pointer",
              transition: "all 0.15s",
            }}
            onMouseEnter={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.35)"; e.currentTarget.style.color = "rgba(255,255,255,0.8)"; }}
            onMouseLeave={(e) => { e.currentTarget.style.borderColor = "rgba(255,255,255,0.15)"; e.currentTarget.style.color = "rgba(255,255,255,0.5)"; }}
          >
            Sign Out
          </button>
        </div>
      </aside>

      <main ref={mainRef} style={{ flex: 1, minWidth: 0, height: "100vh", overflowY: "auto", padding: "0 48px 80px" }} className="main-content">
        <div style={{ maxWidth: 920, margin: "0 auto" }}>{mainContent}</div>
      </main>

      <style>{`
        @media (max-width: 768px) {
          .main-content { padding: 0 20px 80px !important; padding-top: 60px !important; }
        }
        table tbody tr:hover { background: rgba(0,112,173,0.03) !important; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: transparent; }
        ::-webkit-scrollbar-thumb { background: rgba(90,107,125,0.25); border-radius: 3px; }
        ::-webkit-scrollbar-thumb:hover { background: rgba(90,107,125,0.4); }
      `}</style>
    </div>
  );
}
