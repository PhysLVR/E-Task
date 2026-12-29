import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Folder, Lang, Task } from '../types';
import { getMessages } from '../lib/i18n';
import { num } from '../lib/domain';
import { CustomSelect } from './CustomSelect';
import { SlidingTabs } from './SlidingTabs';
import type { ContextMenuItem } from './ContextMenu';
import { IconCheck, IconClose, IconEdit, IconFocus, IconPlus, IconTrash } from './Icons';

interface GraphViewProps {
  lang: Lang;
  tasks: Task[];
  folders: Folder[];
  onToggleDependency: (taskId: string, prereqId: string) => void;
  onEditTask: (task: Task) => void;
  onToggleDone: (task: Task) => void;
  onDeleteTask: (task: Task) => void;
  onNewTask: () => void;
  onFocusTask: (task: Task) => void;
  onOpenContextMenu: (x: number, y: number, items: ContextMenuItem[]) => void;
}

const NODE_W = 208;
const NODE_H = 74;

/** Layout connected dependency chains horizontally on top, isolated tasks in a compact 4-col grid below. */
function computeLayeredLayout(tasks: Task[]): Record<string, { x: number; y: number }> {
  const byId = new Map(tasks.map((t) => [t.id, t]));
  const out: Record<string, { x: number; y: number }> = {};
  const colGap = 264;
  const rowGap = 104;
  const startX = 48;
  let cursorY = 48;

  const adj = new Map<string, Set<string>>();
  for (const t of tasks) adj.set(t.id, new Set());
  for (const t of tasks) {
    for (const depId of t.dependsOn) {
      if (byId.has(depId) && depId !== t.id) {
        adj.get(t.id)!.add(depId);
        adj.get(depId)!.add(t.id);
      }
    }
  }

  const linkedSet = new Set<string>();
  const isolated: Task[] = [];
  for (const t of tasks) {
    if ((adj.get(t.id)?.size ?? 0) > 0) linkedSet.add(t.id);
    else isolated.push(t);
  }

  const depthMemo = new Map<string, number>();
  const getDepth = (id: string, visiting = new Set<string>()): number => {
    if (depthMemo.has(id)) return depthMemo.get(id)!;
    if (visiting.has(id)) return 0;
    visiting.add(id);
    const t = byId.get(id);
    let d = 0;
    if (t) {
      for (const depId of t.dependsOn) {
        if (linkedSet.has(depId)) d = Math.max(d, getDepth(depId, visiting) + 1);
      }
    }
    depthMemo.set(id, d);
    return d;
  };

  const seen = new Set<string>();
  const components: Task[][] = [];
  for (const t of tasks) {
    if (!linkedSet.has(t.id) || seen.has(t.id)) continue;
    const comp: Task[] = [];
    const queue = [t.id];
    seen.add(t.id);
    while (queue.length > 0) {
      const cur = queue.shift()!;
      const node = byId.get(cur);
      if (node) comp.push(node);
      for (const next of adj.get(cur) ?? []) {
        if (!seen.has(next)) {
          seen.add(next);
          queue.push(next);
        }
      }
    }
    components.push(comp);
  }

  for (const comp of components) {
    const layers = new Map<number, Task[]>();
    for (const t of comp) {
      const d = getDepth(t.id);
      const list = layers.get(d) ?? [];
      list.push(t);
      layers.set(d, list);
    }
    const maxLayer = Math.max(0, ...layers.keys());
    const maxRows = Math.max(1, ...Array.from(layers.values(), (l) => l.length));
    for (let d = 0; d <= maxLayer; d++) {
      const list = layers.get(d) ?? [];
      const bandCenterOffset = ((maxRows - list.length) * rowGap) / 2;
      list.forEach((t, i) => {
        out[t.id] = {
          x: startX + d * colGap,
          y: cursorY + bandCenterOffset + i * rowGap,
        };
      });
    }
    cursorY += maxRows * rowGap + 28;
  }

  if (isolated.length > 0) {
    if (components.length > 0) cursorY += 18;
    const cols = Math.min(4, Math.max(2, Math.ceil(Math.sqrt(isolated.length * 1.4))));
    isolated.forEach((t, i) => {
      const col = i % cols;
      const row = Math.floor(i / cols);
      out[t.id] = {
        x: startX + col * (NODE_W + 44),
        y: cursorY + row * (NODE_H + 34),
      };
    });
  }

  return out;
}

export const GraphView: React.FC<GraphViewProps> = ({
  lang,
  tasks,
  folders,
  onToggleDependency,
  onEditTask,
  onToggleDone,
  onDeleteTask,
  onNewTask,
  onFocusTask,
  onOpenContextMenu,
}) => {
  const m = getMessages(lang);
  const isFa = lang === 'fa';
  const stageRef = useRef<HTMLDivElement>(null);

  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [graphMode, setGraphMode] = useState<'all' | 'linked'>('all');
  const [selectedId, setSelectedId] = useState<string | null>(tasks[0]?.id ?? null);
  const [linkTarget, setLinkTarget] = useState('');
  const [positions, setPositions] = useState<Record<string, { x: number; y: number }>>({});
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);

  const [dragNode, setDragNode] = useState<{ id: string; startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [panning, setPanning] = useState<{ startX: number; startY: number; origX: number; origY: number } | null>(null);
  const [connecting, setConnecting] = useState<{ fromId: string; x: number; y: number } | null>(null);
  const [hoverNodeId, setHoverNodeId] = useState<string | null>(null);
  const [expandedNodeId, setExpandedNodeId] = useState<string | null>(null);
  const [hoverEdge, setHoverEdge] = useState<string | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  const scheduleExpand = (id: string) => {
    setHoverNodeId(id);
    if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    hoverTimerRef.current = window.setTimeout(() => {
      setExpandedNodeId(id);
    }, 240);
  };

  const cancelExpand = (id: string) => {
    setHoverNodeId((prev) => (prev === id ? null : prev));
    if (hoverTimerRef.current) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
    setExpandedNodeId((prev) => (prev === id ? null : prev));
  };

  useEffect(() => {
    return () => {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  const folderFiltered = useMemo(
    () => tasks.filter((t) => folderFilter === 'all' || (folderFilter === 'none' ? !t.folderId : t.folderId === folderFilter)),
    [tasks, folderFilter],
  );

  const linkedSet = useMemo(() => {
    const ids = new Set(folderFiltered.map((t) => t.id));
    const connected = new Set<string>();
    for (const t of folderFiltered) {
      for (const depId of t.dependsOn) {
        if (ids.has(depId) && depId !== t.id) {
          connected.add(t.id);
          connected.add(depId);
        }
      }
    }
    return connected;
  }, [folderFiltered]);

  const visible = useMemo(
    () => (graphMode === 'linked' ? folderFiltered.filter((t) => linkedSet.has(t.id)) : folderFiltered),
    [folderFiltered, graphMode, linkedSet],
  );

  const autoLayout = useMemo(() => computeLayeredLayout(visible), [visible]);

  const coords = useMemo(() => {
    const map: Record<string, { x: number; y: number }> = {};
    for (const t of visible) {
      map[t.id] = positions[t.id] ?? autoLayout[t.id] ?? { x: 48, y: 48 };
    }
    return map;
  }, [visible, positions, autoLayout]);

  const folderOf = (id: string | null) => folders.find((f) => f.id === id) ?? null;

  const fitView = useCallback(() => {
    const stage = stageRef.current;
    if (!stage || visible.length === 0) {
      setPan({ x: 0, y: 0 });
      setZoom(1);
      return;
    }
    const pts = visible.map((t) => coords[t.id]).filter(Boolean);
    const minX = Math.min(...pts.map((p) => p.x));
    const minY = Math.min(...pts.map((p) => p.y));
    const maxX = Math.max(...pts.map((p) => p.x + NODE_W));
    const maxY = Math.max(...pts.map((p) => p.y + NODE_H));
    const cw = Math.max(1, maxX - minX);
    const ch = Math.max(1, maxY - minY);
    const rect = stage.getBoundingClientRect();
    const pad = 40;
    const nextZoom = Math.max(0.62, Math.min(1.15, Math.min((rect.width - pad * 2) / cw, (rect.height - pad * 2) / ch)));
    setZoom(nextZoom);
    setPan({
      x: (rect.width - cw * nextZoom) / 2 - minX * nextZoom,
      y: (rect.height - ch * nextZoom) / 2 - minY * nextZoom,
    });
  }, [visible, coords]);

  useEffect(() => {
    const id = requestAnimationFrame(fitView);
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [folderFilter, graphMode]);

  const screenToWorld = (clientX: number, clientY: number) => {
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return { x: 0, y: 0 };
    return {
      x: (clientX - rect.left - pan.x) / zoom,
      y: (clientY - rect.top - pan.y) / zoom,
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = stageRef.current?.getBoundingClientRect();
    if (!rect) return;
    const factor = e.deltaY < 0 ? 1.08 : 0.92;
    const nextZoom = Math.max(0.45, Math.min(1.85, zoom * factor));
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const wx = (mx - pan.x) / zoom;
    const wy = (my - pan.y) / zoom;
    setZoom(nextZoom);
    setPan({ x: mx - wx * nextZoom, y: my - wy * nextZoom });
  };

  const onStagePointerDown = (e: React.PointerEvent) => {
    if (e.button !== 0) return;
    setSelectedId(null);
    setExpandedNodeId(null);
    setPanning({ startX: e.clientX, startY: e.clientY, origX: pan.x, origY: pan.y });
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
  };

  const onStagePointerMove = (e: React.PointerEvent) => {
    if (connecting) {
      const pt = screenToWorld(e.clientX, e.clientY);
      setConnecting((prev) => (prev ? { ...prev, x: pt.x, y: pt.y } : null));
      return;
    }
    if (dragNode) {
      const dx = (e.clientX - dragNode.startX) / zoom;
      const dy = (e.clientY - dragNode.startY) / zoom;
      setPositions((prev) => ({
        ...prev,
        [dragNode.id]: { x: dragNode.origX + dx, y: dragNode.origY + dy },
      }));
      return;
    }
    if (panning) {
      setPan({
        x: panning.origX + (e.clientX - panning.startX),
        y: panning.origY + (e.clientY - panning.startY),
      });
    }
  };

  const onStagePointerUp = () => {
    if (connecting && hoverNodeId && hoverNodeId !== connecting.fromId) {
      onToggleDependency(hoverNodeId, connecting.fromId);
      setSelectedId(hoverNodeId);
    }
    setConnecting(null);
    setDragNode(null);
    setPanning(null);
  };

  const selected = tasks.find((t) => t.id === selectedId) ?? null;
  const blockedBySelected = selected ? tasks.filter((t) => t.dependsOn.includes(selected.id)) : [];
  const availablePrereqs = selected
    ? tasks.filter((t) => t.id !== selected.id && !selected.dependsOn.includes(t.id))
    : [];

  const edges = useMemo(() => {
    const visSet = new Set(visible.map((t) => t.id));
    const list: { key: string; from: Task; to: Task; active: boolean }[] = [];
    for (const t of visible) {
      for (const depId of t.dependsOn) {
        if (!visSet.has(depId)) continue;
        const from = visible.find((x) => x.id === depId);
        if (!from) continue;
        const active = selectedId === t.id || selectedId === from.id || hoverNodeId === t.id || hoverNodeId === from.id;
        list.push({ key: `${from.id}->${t.id}`, from, to: t, active });
      }
    }
    return list;
  }, [visible, selectedId, hoverNodeId]);

  const connectedToFocus = useMemo(() => {
    const focus = hoverNodeId ?? selectedId;
    if (!focus) return null;
    const set = new Set<string>([focus]);
    for (const e of edges) {
      if (e.from.id === focus || e.to.id === focus) {
        set.add(e.from.id);
        set.add(e.to.id);
      }
    }
    return set;
  }, [hoverNodeId, selectedId, edges]);

  const bezier = (x1: number, y1: number, x2: number, y2: number) => {
    const dx = Math.max(54, Math.abs(x2 - x1) * 0.48);
    return `M ${x1} ${y1} C ${x1 + dx} ${y1}, ${x2 - dx} ${y2}, ${x2} ${y2}`;
  };

  const openNodeMenu = (e: React.MouseEvent, t: Task) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedId(t.id);
    onOpenContextMenu(e.clientX, e.clientY, [
      {
        id: 'done',
        label: t.status === 'done' ? (isFa ? 'برگرداندن به باز' : 'Mark as open') : (isFa ? 'تکمیل کار' : 'Mark as done'),
        icon: <IconCheck size={14} />,
        onSelect: () => onToggleDone(t),
      },
      {
        id: 'focus',
        label: isFa ? 'شروع تمرکز روی این کار' : 'Start focus timer',
        icon: <IconFocus size={14} />,
        onSelect: () => onFocusTask(t),
      },
      {
        id: 'edit',
        label: m.tasks.editTask,
        icon: <IconEdit size={14} />,
        onSelect: () => onEditTask(t),
      },
      {
        id: 'clear-deps',
        label: isFa ? 'حذف پیش‌نیازهای این کار' : 'Clear prerequisites',
        disabled: t.dependsOn.length === 0,
        dividerBefore: true,
        onSelect: () => t.dependsOn.forEach((dep) => onToggleDependency(t.id, dep)),
      },
      {
        id: 'del',
        label: m.tasks.delete,
        icon: <IconTrash size={14} />,
        danger: true,
        dividerBefore: true,
        onSelect: () => onDeleteTask(t),
      },
    ]);
  };

  const openCanvasMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    onOpenContextMenu(e.clientX, e.clientY, [
      {
        id: 'new',
        label: m.tasks.newTask,
        icon: <IconPlus size={14} />,
        shortcut: 'N',
        onSelect: onNewTask,
      },
      {
        id: 'auto',
        label: isFa ? 'چیدمان خودکار گره‌ها' : 'Auto-layout nodes',
        dividerBefore: true,
        onSelect: () => {
          setPositions({});
          setTimeout(fitView, 30);
        },
      },
      {
        id: 'fit',
        label: isFa ? 'تنظیم نما (Fit)' : 'Fit view',
        onSelect: fitView,
      },
    ]);
  };

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>{m.graph.title}</h1>
          <p className="muted">{m.graph.subtitle}</p>
        </div>
        <div className="row-gap">
          <SlidingTabs
            value={graphMode}
            onChange={(v) => setGraphMode(v as 'all' | 'linked')}
            options={[
              { value: 'all', label: isFa ? `همه (${num(folderFiltered.length, lang)})` : `All (${folderFiltered.length})` },
              { value: 'linked', label: isFa ? `مرتبط (${num(linkedSet.size, lang)})` : `Linked (${linkedSet.size})` },
            ]}
          />
          <div style={{ minWidth: 168 }}>
            <CustomSelect
              value={folderFilter}
              onChange={setFolderFilter}
              options={[
                { value: 'all', label: m.graph.allFolders },
                { value: 'none', label: m.tasks.noFolder },
                ...folders.map((f) => ({ value: f.id, label: f.name, color: f.color })),
              ]}
            />
          </div>
          <button type="button" className="btn primary" onClick={onNewTask}>
            <IconPlus size={15} />
            <span>{m.tasks.newTask}</span>
          </button>
        </div>
      </div>

      {visible.length === 0 ? (
        <div className="panel muted center-text">
          {graphMode === 'linked'
            ? (isFa ? 'هنوز وابستگی بین کارهای این پوشه تعریف نشده است.' : 'No linked dependencies in this folder yet.')
            : m.graph.empty}
        </div>
      ) : (
        <div className="graph-layout">
          <div
            ref={stageRef}
            className="g-canvas-shell"
            onWheel={handleWheel}
            onPointerDown={onStagePointerDown}
            onPointerMove={onStagePointerMove}
            onPointerUp={onStagePointerUp}
            onPointerLeave={onStagePointerUp}
            onContextMenu={openCanvasMenu}
          >
            <div className="g-toolbar" onPointerDown={(e) => e.stopPropagation()}>
              <button type="button" className="g-tb-btn" onClick={() => setZoom((z) => Math.max(0.45, z - 0.12))}>−</button>
              <span className="g-tb-zoom mono">{Math.round(zoom * 100)}%</span>
              <button type="button" className="g-tb-btn" onClick={() => setZoom((z) => Math.min(1.85, z + 0.12))}>+</button>
              <span className="g-tb-sep" />
              <button type="button" className="g-tb-btn text" onClick={fitView}>{isFa ? 'فیت' : 'Fit'}</button>
              <button
                type="button"
                className="g-tb-btn text"
                onClick={() => {
                  setPositions({});
                  setTimeout(fitView, 30);
                }}
              >
                {isFa ? 'مرتب‌سازی' : 'Auto'}
              </button>
            </div>

            <div className="g-hint">
              {isFa
                ? 'برای اتصال، نقطه کنار کارت را به کارت بعدی بکشید · اسکرول برای زوم · راست‌کلیک برای منو'
                : 'Drag a side port to connect · Scroll to zoom · Right-click for menu'}
            </div>

            <div
              className="g-world"
              style={{ transform: `translate3d(${pan.x}px, ${pan.y}px, 0) scale(${zoom})` }}
            >
              <svg className="g-edges-svg" width="1" height="1" overflow="visible">
                <defs>
                  <marker id="ge-arrow" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto">
                    <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--muted)" />
                  </marker>
                  <marker id="ge-arrow-act" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto">
                    <path d="M 0 1.2 L 9 5 L 0 8.8 z" fill="var(--accent)" />
                  </marker>
                </defs>

                {edges.map(({ key, from, to, active }) => {
                  const a = coords[from.id];
                  const b = coords[to.id];
                  if (!a || !b) return null;
                  const x1 = a.x + NODE_W / 2;
                  const y1 = a.y + NODE_H / 2;
                  const x2 = b.x + NODE_W / 2;
                  const y2 = b.y + NODE_H / 2;
                  const d = bezier(x1, y1, x2, y2);
                  const isHov = hoverEdge === key;
                  return (
                    <g key={key} className="g-edge-group">
                      <path
                        d={d}
                        fill="none"
                        stroke="transparent"
                        strokeWidth={14}
                        style={{ cursor: 'pointer', pointerEvents: 'stroke' }}
                        onMouseEnter={() => setHoverEdge(key)}
                        onMouseLeave={() => setHoverEdge(null)}
                        onClick={(e) => {
                          e.stopPropagation();
                          onToggleDependency(to.id, from.id);
                        }}
                      />
                      <path
                        d={d}
                        fill="none"
                        stroke={isHov ? 'var(--danger)' : active ? 'var(--accent)' : 'var(--border-2)'}
                        strokeWidth={isHov ? 2.6 : active ? 2.3 : 1.6}
                        strokeDasharray={isHov ? '5 3' : undefined}
                        markerEnd={active ? 'url(#ge-arrow-act)' : 'url(#ge-arrow)'}
                        opacity={active || isHov ? 1 : connectedToFocus ? 0.35 : 0.8}
                        style={{ transition: 'stroke 180ms ease, opacity 180ms ease', pointerEvents: 'none' }}
                      />
                    </g>
                  );
                })}

                {connecting && coords[connecting.fromId] && (
                  <path
                    d={bezier(
                      coords[connecting.fromId].x + NODE_W,
                      coords[connecting.fromId].y + NODE_H / 2,
                      connecting.x,
                      connecting.y,
                    )}
                    fill="none"
                    stroke="var(--accent)"
                    strokeWidth={2.2}
                    strokeDasharray="5 4"
                    markerEnd="url(#ge-arrow-act)"
                    style={{ pointerEvents: 'none' }}
                  />
                )}
              </svg>

              {visible.map((t) => {
                const c = coords[t.id] ?? { x: 48, y: 48 };
                const isSel = t.id === selectedId;
                const isExpanded = expandedNodeId === t.id || isSel;
                const isDim = connectedToFocus && !connectedToFocus.has(t.id) && !connecting;
                const folder = folderOf(t.folderId);
                const col = folder?.color ?? 'var(--accent)';
                const inCount = t.dependsOn.length;
                const outCount = tasks.filter((x) => x.dependsOn.includes(t.id)).length;
                const degree = inCount + outCount;
                const dotSize = Math.min(34, 18 + degree * 4);

                return (
                  <div
                    key={t.id}
                    className={`g-obs-node ${isSel ? 'selected' : ''} ${isExpanded ? 'expanded' : ''} ${t.status === 'done' ? 'done' : ''} ${isDim ? 'dimmed' : ''} ${connecting && hoverNodeId === t.id && connecting.fromId !== t.id ? 'drop-link' : ''}`}
                    style={{
                      transform: `translate3d(${c.x + NODE_W / 2}px, ${c.y + NODE_H / 2}px, 0)`,
                      ['--node-color' as string]: col,
                      ['--dot-size' as string]: `${dotSize}px`,
                    }}
                    onMouseEnter={() => scheduleExpand(t.id)}
                    onMouseLeave={() => cancelExpand(t.id)}
                    onPointerDown={(e) => {
                      if (e.button !== 0) return;
                      e.stopPropagation();
                      setSelectedId(t.id);
                      setExpandedNodeId(t.id);
                      setDragNode({ id: t.id, startX: e.clientX, startY: e.clientY, origX: c.x, origY: c.y });
                    }}
                    onDoubleClick={(e) => {
                      e.stopPropagation();
                      onEditTask(t);
                    }}
                    onContextMenu={(e) => openNodeMenu(e, t)}
                  >
                    <div className="g-obs-dot" aria-hidden="true">
                      {t.status === 'done' && <IconCheck size={10} />}
                    </div>
                    <span className="g-obs-label" dir="auto">{t.title}</span>

                    <div className="g-obs-popover" role="region" aria-label={t.title}>
                      <span className="g-node-stripe" aria-hidden="true" />
                      <div className="g-node-top">
                        <span className="g-node-title" dir="auto">{t.title}</span>
                        {t.status === 'done' && (
                          <span className="g-done-dot" title="done">
                            <IconCheck size={10} />
                          </span>
                        )}
                      </div>
                      <div className="g-node-meta">
                        <span className="mono">E{num(t.energy, lang)} · {num(t.estimate, lang)}m</span>
                        {(inCount > 0 || outCount > 0) && (
                          <span className="g-node-links mono">
                            {inCount > 0 ? `←${inCount}` : ''} {outCount > 0 ? `→${outCount}` : ''}
                          </span>
                        )}
                      </div>
                      <button
                        type="button"
                        className="g-port g-port-out"
                        title={isFa ? 'برای اتصال بکشید' : 'Drag to connect'}
                        onPointerDown={(e) => {
                          e.stopPropagation();
                          const pt = screenToWorld(e.clientX, e.clientY);
                          setConnecting({ fromId: t.id, x: pt.x, y: pt.y });
                        }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <aside className="panel graph-inspector">
            {!selected ? (
              <p className="muted">{m.graph.selectHint}</p>
            ) : (
              <>
                <div className="g-insp-head">
                  <h3 dir="auto">{selected.title}</h3>
                  <div className="g-insp-meta">
                    <span className="chip mono">E{num(selected.energy, lang)}</span>
                    <span className="chip mono">{num(selected.estimate, lang)}m</span>
                    <button type="button" className="btn sm" onClick={() => onEditTask(selected)}>
                      {m.tasks.editTask}
                    </button>
                  </div>
                </div>

                <div className="g-sec">
                  <div className="g-sec-title">{m.graph.dependsOn}</div>
                  {selected.dependsOn.length === 0 ? (
                    <span className="muted small-empty">—</span>
                  ) : (
                    <div className="g-chips">
                      {selected.dependsOn.map((depId) => {
                        const dep = tasks.find((x) => x.id === depId);
                        if (!dep) return null;
                        return (
                          <div key={depId} className="g-link-row">
                            <span dir="auto" className="g-link-title">{dep.title}</span>
                            <button
                              type="button"
                              className="icon-btn sm-icon"
                              aria-label={m.graph.removeLink}
                              onClick={() => onToggleDependency(selected.id, depId)}
                            >
                              <IconClose size={13} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>

                {availablePrereqs.length > 0 && (
                  <div className="g-sec">
                    <div className="g-sec-title">{m.graph.addLink}</div>
                    <CustomSelect
                      value={linkTarget}
                      placeholder={m.graph.noLink}
                      onChange={(val) => {
                        if (!val) return;
                        onToggleDependency(selected.id, val);
                        setLinkTarget('');
                      }}
                      options={availablePrereqs.map((t) => ({
                        value: t.id,
                        label: t.title,
                        color: folderOf(t.folderId)?.color ?? 'var(--accent)',
                      }))}
                    />
                  </div>
                )}

                <div className="g-sec">
                  <div className="g-sec-title">{m.graph.blocks}</div>
                  {blockedBySelected.length === 0 ? (
                    <span className="muted small-empty">—</span>
                  ) : (
                    <div className="g-chips">
                      {blockedBySelected.map((bt) => (
                        <button
                          key={bt.id}
                          type="button"
                          className="g-link-row clickable"
                          onClick={() => setSelectedId(bt.id)}
                        >
                          <span dir="auto" className="g-link-title">{bt.title}</span>
                          <span className="mono muted">E{num(bt.energy, lang)}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </aside>
        </div>
      )}
    </div>
  );
};
