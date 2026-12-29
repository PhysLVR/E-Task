import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Lang, Skill } from '../types';
import { getMessages } from '../lib/i18n';
import { levelProgress, num } from '../lib/domain';
import { IconPlus, IconTrash } from './Icons';
import { CustomSelect } from './CustomSelect';

interface SkillsViewProps {
  lang: Lang;
  skills: Skill[];
  onAddSkill: (data: { name: string; parentId: string | null; color: string; description?: string }) => void;
  onLogXp: (skillId: string, delta: number) => void;
  onDeleteSkill: (skillId: string) => void;
}

const COLORS = ['#14968c', '#4f5f9e', '#c98a2c', '#d95370', '#3f6e3a', '#8b4b9c'];
const CARD_W = 196;
const CARD_H = 78;
const GAP_X = 26;
const GAP_Y = 74;

interface PositionedSkill {
  skill: Skill;
  x: number;
  y: number;
}

interface TreeEdge {
  key: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  active: boolean;
}

function computeSkillTreeLayout(skills: Skill[]): {
  nodes: PositionedSkill[];
  edges: TreeEdge[];
  width: number;
  height: number;
} {
  if (skills.length === 0) return { nodes: [], edges: [], width: 600, height: 320 };

  const idSet = new Set(skills.map((s) => s.id));
  const childrenMap = new Map<string | null, Skill[]>();
  for (const sk of skills) {
    const parent = sk.parentId && idSet.has(sk.parentId) ? sk.parentId : null;
    const list = childrenMap.get(parent) ?? [];
    list.push(sk);
    childrenMap.set(parent, list);
  }

  // Recursive subtree width measurement prevents overlap even with 10+ siblings
  const widthMemo = new Map<string, number>();
  const measureWidth = (id: string, visiting = new Set<string>()): number => {
    if (widthMemo.has(id)) return widthMemo.get(id)!;
    if (visiting.has(id)) return CARD_W;
    visiting.add(id);
    const ch = childrenMap.get(id) ?? [];
    if (ch.length === 0) {
      widthMemo.set(id, CARD_W);
      return CARD_W;
    }
    // If a node has many direct leaf children (> 4), wrap them into balanced rows so the tree stays compact & readable!
    const allLeaves = ch.every((c) => (childrenMap.get(c.id) ?? []).length === 0);
    if (allLeaves && ch.length > 4) {
      const cols = Math.min(4, Math.ceil(Math.sqrt(ch.length * 1.4)));
      const w = cols * CARD_W + (cols - 1) * GAP_X;
      widthMemo.set(id, w);
      return w;
    }
    const total =
      ch.reduce((sum, c) => sum + measureWidth(c.id, visiting), 0) + (ch.length - 1) * GAP_X;
    const w = Math.max(CARD_W, total);
    widthMemo.set(id, w);
    return w;
  };

  const posMap = new Map<string, { x: number; y: number }>();
  const place = (sk: Skill, leftX: number, topY: number) => {
    const subW = measureWidth(sk.id);
    posMap.set(sk.id, { x: leftX + (subW - CARD_W) / 2, y: topY });
    const ch = childrenMap.get(sk.id) ?? [];
    if (ch.length === 0) return;

    const allLeaves = ch.every((c) => (childrenMap.get(c.id) ?? []).length === 0);
    if (allLeaves && ch.length > 4) {
      const cols = Math.min(4, Math.ceil(Math.sqrt(ch.length * 1.4)));
      const gridW = cols * CARD_W + (cols - 1) * GAP_X;
      const startX = leftX + (subW - gridW) / 2;
      ch.forEach((child, idx) => {
        const col = idx % cols;
        const row = Math.floor(idx / cols);
        posMap.set(child.id, {
          x: startX + col * (CARD_W + GAP_X),
          y: topY + CARD_H + GAP_Y + row * (CARD_H + 34),
        });
      });
      return;
    }

    let cursorX = leftX;
    for (const child of ch) {
      const childW = measureWidth(child.id);
      place(child, cursorX, topY + CARD_H + GAP_Y);
      cursorX += childW + GAP_X;
    }
  };

  const roots = childrenMap.get(null) ?? [];
  let rootX = 48;
  for (const r of roots) {
    place(r, rootX, 48);
    rootX += measureWidth(r.id) + GAP_X * 2;
  }

  const nodes: PositionedSkill[] = [];
  let maxX = 400;
  let maxY = 260;
  for (const sk of skills) {
    const p = posMap.get(sk.id) ?? { x: 48, y: 48 };
    nodes.push({ skill: sk, x: p.x, y: p.y });
    maxX = Math.max(maxX, p.x + CARD_W + 48);
    maxY = Math.max(maxY, p.y + CARD_H + 48);
  }

  const edges: TreeEdge[] = [];
  for (const sk of skills) {
    if (!sk.parentId || !idSet.has(sk.parentId)) continue;
    const from = posMap.get(sk.parentId);
    const to = posMap.get(sk.id);
    if (!from || !to) continue;
    edges.push({
      key: `${sk.parentId}->${sk.id}`,
      x1: from.x + CARD_W / 2,
      y1: from.y + CARD_H,
      x2: to.x + CARD_W / 2,
      y2: to.y,
      color: sk.color,
      active: false,
    });
  }

  return { nodes, edges, width: maxX, height: maxY };
}

export const SkillsView: React.FC<SkillsViewProps> = ({ lang, skills, onAddSkill, onLogXp, onDeleteSkill }) => {
  const m = getMessages(lang);
  const isFa = lang === 'fa';
  const stageRef = useRef<HTMLDivElement>(null);

  const [selectedId, setSelectedId] = useState<string | null>(skills[0]?.id ?? null);
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [parentId, setParentId] = useState('');
  const [color, setColor] = useState(COLORS[0]);
  const [desc, setDesc] = useState('');

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [panning, setPanning] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);

  const selected = skills.find((s) => s.id === selectedId) ?? skills[0] ?? null;
  const layout = useMemo(() => computeSkillTreeLayout(skills), [skills]);

  const fitView = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || layout.nodes.length === 0) {
      setPan({ x: 0, y: 0 });
      setZoom(1);
      return;
    }
    const rect = stage.getBoundingClientRect();
    const pad = 20;
    const topPad = 56;
    const availW = Math.max(120, rect.width - pad * 2);
    const availH = Math.max(120, rect.height - topPad - pad);
    const nextZoom = Math.max(
      0.24,
      Math.min(1.06, Math.min(availW / layout.width, availH / layout.height)),
    );
    setZoom(nextZoom);
    setPan({
      x: (rect.width - layout.width * nextZoom) / 2,
      y: topPad + Math.max(0, (availH - layout.height * nextZoom) / 2),
    });
  }, [layout.nodes.length, layout.width, layout.height]);

  useEffect(() => {
    const id = requestAnimationFrame(fitView);
    return () => cancelAnimationFrame(id);
  }, [fitView]);

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextZoom = Math.max(0.45, Math.min(1.8, zoom * factor));
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
  };

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    onAddSkill({
      name: name.trim(),
      parentId: parentId || null,
      color,
      description: desc.trim(),
    });
    setName('');
    setDesc('');
    setAdding(false);
  };

  const childrenOfSelected = selected ? skills.filter((s) => s.parentId === selected.id) : [];

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>{m.skills.title}</h1>
          <p className="muted">{m.skills.subtitle}</p>
        </div>
        <button type="button" className="btn primary" onClick={() => setAdding((v) => !v)}>
          <IconPlus size={15} />
          <span>{m.skills.newSkill}</span>
        </button>
      </div>

      {adding && (
        <form className="panel form-grid" onSubmit={handleCreate}>
          <label className="field">
            <span>{m.skills.name}</span>
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} required autoFocus />
          </label>
          <div className="field">
            <span>{m.skills.parent}</span>
            <CustomSelect
              value={parentId}
              onChange={setParentId}
              options={[
                { value: '', label: m.skills.root },
                ...skills.map((sk) => ({ value: sk.id, label: sk.name, color: sk.color })),
              ]}
            />
          </div>
          <label className="field span-2">
            <span>{m.skills.description}</span>
            <input className="input" value={desc} onChange={(e) => setDesc(e.target.value)} />
          </label>
          <div className="field">
            <span>{m.skills.color}</span>
            <div className="accent-row">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  className={`accent-dot ${color === c ? 'active' : ''}`}
                  style={{ background: c }}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
          </div>
          <div className="modal-actions">
            <button type="button" className="btn" onClick={() => setAdding(false)}>{m.skills.cancel}</button>
            <button type="submit" className="btn primary">{m.skills.save}</button>
          </div>
        </form>
      )}

      {skills.length === 0 ? (
        <div className="panel muted center-text">
          {isFa ? 'هنوز مهارتی ثبت نشده است. اولین شاخه را اضافه کن.' : 'No skills yet. Add your first branch.'}
        </div>
      ) : (
        <div className="skills-layout-pro">
          <div
            ref={stageRef}
            className="g-canvas-shell skill-canvas-shell"
            onWheel={handleWheel}
            onPointerDown={(e) => {
              if (e.button !== 0 || (e.target as HTMLElement).closest('.sk-node-card, .g-toolbar')) return;
              setPanning({ startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y });
              (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
            }}
            onPointerMove={(e) => {
              if (!panning) return;
              setPan({
                x: panning.origX + (e.clientX - panning.startX),
                y: panning.origY + (e.clientY - panning.startY),
              });
            }}
            onPointerUp={() => setPanning(null)}
          >
            <div className="g-toolbar">
              <button type="button" className="g-tb-btn" onClick={() => setZoom((z) => Math.max(0.24, z - 0.1))}>−</button>
              <span className="g-tb-zoom">{Math.round(zoom * 100)}%</span>
              <button type="button" className="g-tb-btn" onClick={() => setZoom((z) => Math.min(1.8, z + 0.1))}>+</button>
              <span className="g-sep" />
              <button type="button" className="g-tb-btn text" onClick={fitView}>
                {isFa ? 'تنظیم نما' : 'Fit'}
              </button>
            </div>

            <div
              className="g-world"
              style={{ transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})` }}
            >
              <svg className="g-edges-svg" width={layout.width} height={layout.height}>
                {layout.edges.map((e) => {
                  const midY = e.y1 + (e.y2 - e.y1) * 0.45;
                  const isActive =
                    selected && (e.key.startsWith(`${selected.id}->`) || e.key.endsWith(`->${selected.id}`));
                  return (
                    <path
                      key={e.key}
                      d={`M ${e.x1} ${e.y1} C ${e.x1} ${midY}, ${e.x2} ${midY}, ${e.x2} ${e.y2}`}
                      fill="none"
                      stroke={isActive ? e.color : 'color-mix(in srgb, var(--border-2) 90%, transparent)'}
                      strokeWidth={isActive ? 2.6 : 1.75}
                      strokeOpacity={isActive ? 0.95 : 0.72}
                      style={{ transition: 'stroke 180ms ease, stroke-width 180ms ease, stroke-opacity 180ms ease' }}
                    />
                  );
                })}
              </svg>

              {layout.nodes.map(({ skill: sk, x, y }) => {
                const lp = levelProgress(sk.xp);
                const isActive = selected?.id === sk.id;
                return (
                  <button
                    key={sk.id}
                    type="button"
                    className={`sk-node-card ${isActive ? 'active' : ''}`}
                    style={{
                      transform: `translate(${x}px, ${y}px)`,
                      width: CARD_W,
                      height: CARD_H,
                      borderColor: isActive ? sk.color : undefined,
                      boxShadow: isActive ? `0 0 0 2px color-mix(in srgb, ${sk.color} 28%, transparent), var(--elev-1)` : undefined,
                    }}
                    onClick={() => setSelectedId(sk.id)}
                  >
                    <div className="sk-node-top">
                      <span className="sk-node-dot" style={{ background: sk.color }} />
                      <span className="sk-node-title">{sk.name}</span>
                      <span className="sk-level-pill" style={{ color: sk.color, background: `color-mix(in srgb, ${sk.color} 14%, transparent)` }}>
                        L{num(lp.level, lang)}
                      </span>
                    </div>
                    <div className="sk-node-bar">
                      <div className="sk-node-bar-fill" style={{ width: `${lp.percent}%`, background: sk.color }} />
                    </div>
                    <div className="sk-node-meta">
                      <span>{num(lp.current, lang)} / {num(lp.needed, lang)} XP</span>
                      <span>{num(lp.percent, lang)}%</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {selected && (() => {
            const lp = levelProgress(selected.xp);
            const r = 34;
            const c = 2 * Math.PI * r;
            const dash = (lp.percent / 100) * c;
            return (
              <aside className="panel skill-detail-pro">
                <div className="sk-detail-ring-row">
                  <svg width="84" height="84" viewBox="0 0 84 84" className="sk-ring-svg">
                    <circle cx="42" cy="42" r={r} fill="none" stroke="var(--panel-2)" strokeWidth="7" />
                    <circle
                      cx="42"
                      cy="42"
                      r={r}
                      fill="none"
                      stroke={selected.color}
                      strokeWidth="7"
                      strokeLinecap="round"
                      strokeDasharray={`${dash} ${c}`}
                      transform="rotate(-90 42 42)"
                    />
                    <text x="42" y="46" textAnchor="middle" fill="var(--text)" fontSize="15" fontWeight="700">
                      L{num(lp.level, lang)}
                    </text>
                  </svg>
                  <div className="sk-detail-head">
                    <h3>{selected.name}</h3>
                    <span className="muted" style={{ fontSize: 12 }}>
                      {num(selected.xp, lang)} XP · {num(lp.needed - lp.current, lang)} {m.skills.nextLevel}
                    </span>
                  </div>
                </div>

                {selected.description && <p className="muted sk-desc">{selected.description}</p>}

                <div className="xp-meter">
                  <div className="xp-fill" style={{ width: `${lp.percent}%`, background: selected.color }} />
                </div>

                {childrenOfSelected.length > 0 && (
                  <div className="sk-sub-list">
                    <span className="sk-sub-label">
                      {isFa ? `زیرشاخه‌ها (${num(childrenOfSelected.length, lang)})` : `Branches (${childrenOfSelected.length})`}
                    </span>
                    <div className="sk-sub-chips">
                      {childrenOfSelected.map((ch) => (
                        <button
                          key={ch.id}
                          type="button"
                          className="chip sk-sub-chip"
                          onClick={() => setSelectedId(ch.id)}
                        >
                          <span className="swatch-dot" style={{ background: ch.color, width: 7, height: 7 }} />
                          <span>{ch.name}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                <div className="inline-actions sk-detail-actions">
                  <button type="button" className="btn primary" onClick={() => onLogXp(selected.id, 15)}>
                    {m.skills.logXp}
                  </button>
                  <button type="button" className="btn danger" onClick={() => onDeleteSkill(selected.id)}>
                    <IconTrash size={14} />
                    <span>{m.skills.delete}</span>
                  </button>
                </div>
              </aside>
            );
          })()}
        </div>
      )}
    </div>
  );
};
