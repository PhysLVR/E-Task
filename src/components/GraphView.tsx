import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Folder, Lang, Task } from '../types';
import { getMessages } from '../lib/i18n';
import { num } from '../lib/domain';
import { CustomSelect } from './CustomSelect';
import { SlidingTabs } from './SlidingTabs';
import type { ContextMenuItem } from './ContextMenu';
import { IconCheck, IconClose, IconEdit, IconFocus, IconPlus, IconSearch, IconTrash } from './Icons';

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

interface SimNode {
  id: string;
  task: Task;
  color: string;
  deg: number;
  r: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  opacity: number;
  phase: number;
}

interface SimEdge {
  a: SimNode;
  b: SimNode;
  opacity: number;
}

function readThemePalette() {
  const cs = getComputedStyle(document.documentElement);
  const pick = (name: string, fallback: string) => cs.getPropertyValue(name).trim() || fallback;
  return {
    text: pick('--text', '#1c2028'),
    muted: pick('--muted', '#6c7280'),
    border: pick('--border-2', '#c8c4bc'),
    panel: pick('--panel', '#ffffff'),
    accent: pick('--accent', '#b03a28'),
    ok: pick('--ok', '#3f6e3a'),
  };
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

  const shellRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [folderFilter, setFolderFilter] = useState<string>('all');
  const [graphMode, setGraphMode] = useState<'all' | 'linked'>('all');
  const [query, setQuery] = useState('');
  const [floating, setFloating] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [hoverCard, setHoverCard] = useState<{ task: Task; x: number; y: number } | null>(null);
  const [linkTarget, setLinkTarget] = useState('');
  const [zoomPct, setZoomPct] = useState(100);

  // Mutable simulation refs (never cause React re-renders at 60fps)
  const nodesRef = useRef<SimNode[]>([]);
  const edgesRef = useRef<SimEdge[]>([]);
  const adjRef = useRef<Map<string, Set<string>>>(new Map());
  const camRef = useRef({ x: 0, y: 0, scale: 1 });
  const targetCamRef = useRef({ x: 0, y: 0, scale: 1 });
  const alphaRef = useRef(0.95);
  const timeRef = useRef(0);
  const floatingRef = useRef(floating);
  const selectedIdRef = useRef<string | null>(selectedId);
  const hoveredIdRef = useRef<string | null>(null);
  const searchRef = useRef('');
  const dragNodeRef = useRef<SimNode | null>(null);
  const isPanningRef = useRef(false);
  const pointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{ dist: number; scale: number } | null>(null);
  const downPosRef = useRef<{ x: number; y: number } | null>(null);
  const lastPosRef = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const hoverTimerRef = useRef<number | null>(null);

  useEffect(() => {
    floatingRef.current = floating;
    if (floating) alphaRef.current = Math.max(alphaRef.current, 0.25);
  }, [floating]);

  useEffect(() => {
    selectedIdRef.current = selectedId;
  }, [selectedId]);

  useEffect(() => {
    searchRef.current = query.trim().toLowerCase();
    if (!searchRef.current) return;
    const match = nodesRef.current.find((n) => n.task.title.toLowerCase().includes(searchRef.current));
    if (match) {
      setSelectedId(match.id);
      const scale = Math.max(targetCamRef.current.scale, 1.35);
      targetCamRef.current.scale = scale;
      targetCamRef.current.x = -match.x * scale;
      targetCamRef.current.y = -match.y * scale;
    }
  }, [query]);

  const folderOf = useCallback(
    (id: string | null) => folders.find((f) => f.id === id) ?? null,
    [folders],
  );

  const folderFiltered = useMemo(
    () =>
      tasks.filter(
        (t) => folderFilter === 'all' || (folderFilter === 'none' ? !t.folderId : t.folderId === folderFilter),
      ),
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

  // Sync tasks/edges into simulation while preserving existing node positions
  useEffect(() => {
    const palette = readThemePalette();
    const oldPos = new Map(
      nodesRef.current.map((n) => [n.id, { x: n.x, y: n.y, vx: n.vx * 0.2, vy: n.vy * 0.2, opacity: n.opacity }]),
    );
    const visIds = new Set(visible.map((t) => t.id));
    const deg = new Map<string, number>();
    for (const t of visible) {
      for (const dep of t.dependsOn) {
        if (visIds.has(dep) && dep !== t.id) {
          deg.set(t.id, (deg.get(t.id) ?? 0) + 1);
          deg.set(dep, (deg.get(dep) ?? 0) + 1);
        }
      }
    }
    const maxDeg = Math.max(1, ...visible.map((t) => deg.get(t.id) ?? 0));
    const W = shellRef.current?.clientWidth || 720;
    const H = shellRef.current?.clientHeight || 480;
    const spread = Math.min(W, H) * 0.44;
    const goldenAngle = 2.399963229728653;

    const nextNodes: SimNode[] = visible.map((t, i) => {
      const prev = oldPos.get(t.id);
      const d = deg.get(t.id) ?? 0;
      const ang = i * goldenAngle;
      const rad = spread * Math.sqrt((i + 1) / Math.max(1, visible.length));
      const f = folderOf(t.folderId);
      return {
        id: t.id,
        task: t,
        color: f?.color ?? palette.accent,
        deg: d,
        r: 4.8 + Math.sqrt(d / maxDeg) * 6.8,
        x: prev ? prev.x : Math.cos(ang) * rad,
        y: prev ? prev.y : Math.sin(ang) * rad,
        vx: prev ? prev.vx : 0,
        vy: prev ? prev.vy : 0,
        opacity: prev ? prev.opacity : 1,
        phase: (i * 1.618) % (Math.PI * 2),
      };
    });

    const nodeMap = new Map(nextNodes.map((n) => [n.id, n]));
    const nextAdj = new Map<string, Set<string>>();
    for (const n of nextNodes) nextAdj.set(n.id, new Set());
    const nextEdges: SimEdge[] = [];

    for (const t of visible) {
      const b = nodeMap.get(t.id);
      if (!b) continue;
      for (const depId of t.dependsOn) {
        if (depId === t.id) continue;
        const a = nodeMap.get(depId);
        if (!a) continue;
        nextEdges.push({ a, b, opacity: 0.25 });
        nextAdj.get(a.id)!.add(b.id);
        nextAdj.get(b.id)!.add(a.id);
      }
    }

    nodesRef.current = nextNodes;
    edgesRef.current = nextEdges;
    adjRef.current = nextAdj;
    alphaRef.current = 0.9;
  }, [visible, folderOf]);

  const resetView = useCallback(() => {
    const nodes = nodesRef.current;
    const shell = shellRef.current;
    if (!nodes.length || !shell) {
      targetCamRef.current = { x: 0, y: 0, scale: 1 };
      return;
    }
    const minX = Math.min(...nodes.map((n) => n.x - n.r));
    const maxX = Math.max(...nodes.map((n) => n.x + n.r));
    const minY = Math.min(...nodes.map((n) => n.y - n.r));
    const maxY = Math.max(...nodes.map((n) => n.y + n.r));
    const cw = Math.max(80, maxX - minX);
    const ch = Math.max(80, maxY - minY);
    const pad = 56;
    const s = Math.max(0.42, Math.min(1.35, Math.min((shell.clientWidth - pad * 2) / cw, (shell.clientHeight - pad * 2) / ch)));
    const cx = (minX + maxX) / 2;
    const cy = (minY + maxY) / 2;
    targetCamRef.current = { x: -cx * s, y: -cy * s, scale: s };
  }, []);

  const reheat = useCallback(() => {
    alphaRef.current = 0.95;
    for (const n of nodesRef.current) {
      n.vx += (Math.random() - 0.5) * 2.4;
      n.vy += (Math.random() - 0.5) * 2.4;
    }
  }, []);

  const zoomBy = useCallback((factor: number) => {
    const next = Math.min(3.5, Math.max(0.32, targetCamRef.current.scale * factor));
    const ratio = next / targetCamRef.current.scale;
    targetCamRef.current.x *= ratio;
    targetCamRef.current.y *= ratio;
    targetCamRef.current.scale = next;
  }, []);

  const screenToWorld = (sx: number, sy: number) => {
    const canvas = canvasRef.current;
    const W = canvas?.clientWidth || 720;
    const H = canvas?.clientHeight || 480;
    const cam = camRef.current;
    return {
      x: (sx - W / 2 - cam.x) / cam.scale,
      y: (sy - H / 2 - cam.y) / cam.scale,
    };
  };

  const pickNode = (sx: number, sy: number): SimNode | null => {
    const w = screenToWorld(sx, sy);
    const nodes = nodesRef.current;
    for (let i = nodes.length - 1; i >= 0; i--) {
      const n = nodes[i];
      const dx = w.x - n.x;
      const dy = w.y - n.y;
      const hitR = n.r + 10;
      if (dx * dx + dy * dy <= hitR * hitR) return n;
    }
    return null;
  };

  // Main 60fps force-directed physics + canvas render loop (matching TAA FloatingGraph)
  useEffect(() => {
    let rafId = 0;
    let lastTs = performance.now();
    let lastZoomReport = 0;

    const loop = (now: number) => {
      const dt = (now - lastTs) / 1000;
      lastTs = now;
      const canvas = canvasRef.current;
      const shell = shellRef.current;
      if (canvas && shell) {
        const dpr = window.devicePixelRatio || 1;
        const W = Math.max(1, shell.clientWidth);
        const H = Math.max(1, shell.clientHeight);
        if (canvas.width !== Math.floor(W * dpr) || canvas.height !== Math.floor(H * dpr)) {
          canvas.width = Math.floor(W * dpr);
          canvas.height = Math.floor(H * dpr);
        }

        const step = Math.min(1.5, Math.max(0.25, dt * 60));
        timeRef.current += 0.008 * step;

        // Snappy, non-sluggish camera easing
        const cam = camRef.current;
        const target = targetCamRef.current;
        const camEase = 1 - Math.pow(0.72, step);
        cam.x += (target.x - cam.x) * camEase;
        cam.y += (target.y - cam.y) * camEase;
        cam.scale += (target.scale - cam.scale) * camEase;
        if (Math.abs(target.x - cam.x) < 0.05) cam.x = target.x;
        if (Math.abs(target.y - cam.y) < 0.05) cam.y = target.y;
        if (Math.abs(target.scale - cam.scale) < 0.0005) cam.scale = target.scale;
        if (now - lastZoomReport > 100) {
          const pct = Math.round(cam.scale * 100);
          setZoomPct((prev) => (prev === pct ? prev : pct));
          lastZoomReport = now;
        }

        // Crisp cooling physics that settles cleanly to stillness
        const minAlpha = floatingRef.current ? 0.04 : 0;
        const nextAlpha = alphaRef.current * Math.pow(0.96, step);
        alphaRef.current = nextAlpha < 0.004 && minAlpha === 0 ? 0 : Math.max(minAlpha, nextAlpha);
        const alpha = alphaRef.current;
        const nodes = nodesRef.current;
        const edges = edgesRef.current;
        const N = nodes.length;
        const repulsion = 5200;
        const gravity = 0.02;
        const damping = Math.pow(0.76, step);
        const maxSpeed = 6.5;

        if (alpha > 0) {
          for (let i = 0; i < N; i++) {
            const a = nodes[i];
            a.vx += -a.x * gravity * alpha * step;
            a.vy += -a.y * gravity * alpha * step;

            if (floatingRef.current) {
              a.vx += Math.sin(timeRef.current * 0.85 + a.phase) * 0.012 * step;
              a.vy += Math.cos(timeRef.current * 0.7 + a.phase) * 0.012 * step;
            }

            for (let j = i + 1; j < N; j++) {
              const b = nodes[j];
              const dx = a.x - b.x;
              const dy = a.y - b.y;
              const distSqRaw = dx * dx + dy * dy;
              const dist2 = distSqRaw + 1200;
              const minDist = a.r + b.r + 58;
              if (distSqRaw < 95000 || distSqRaw < minDist * minDist * 3.5) {
                const dist = Math.sqrt(dist2);
                let f = (repulsion / dist2) * alpha;
                const realDist = Math.sqrt(distSqRaw) || 1;
                if (realDist < minDist) {
                  f += ((minDist - realDist) / minDist) * 0.65;
                }
                const fx = (dx / dist) * f * step;
                const fy = (dy / dist) * f * step;
                a.vx += fx;
                a.vy += fy;
                b.vx -= fx;
                b.vy -= fy;
              }
            }
          }

          for (let i = 0; i < edges.length; i++) {
            const e = edges[i];
            const dx = e.b.x - e.a.x;
            const dy = e.b.y - e.a.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            const ideal = 148;
            const k = 0.028 * alpha;
            const f = (dist - ideal) * k * step;
            const fx = (dx / dist) * f;
            const fy = (dy / dist) * f;
            e.a.vx += fx;
            e.a.vy += fy;
            e.b.vx -= fx;
            e.b.vy -= fy;
          }

          for (let i = 0; i < N; i++) {
            const n = nodes[i];
            if (n === dragNodeRef.current) continue;
            n.vx *= damping;
            n.vy *= damping;
            const speed = Math.hypot(n.vx, n.vy);
            if (speed > maxSpeed) {
              const s = maxSpeed / speed;
              n.vx *= s;
              n.vy *= s;
            }
            if (speed > 0.01) {
              n.x += n.vx * step;
              n.y += n.vy * step;
            } else {
              n.vx = 0;
              n.vy = 0;
            }
          }
        }

        // Draw frame
        const ctx = canvas.getContext('2d');
        if (ctx) {
          const pal = readThemePalette();
          ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
          ctx.clearRect(0, 0, W, H);
          ctx.save();
          ctx.translate(W / 2 + cam.x, H / 2 + cam.y);
          ctx.scale(cam.scale, cam.scale);

          const focusId = hoveredIdRef.current ?? selectedIdRef.current;
          const neighbors = focusId ? adjRef.current.get(focusId) : null;
          const term = searchRef.current;

          // Hairline edges with crisp opacity lerp
          for (let i = 0; i < edges.length; i++) {
            const e = edges[i];
            const isHot = focusId && (e.a.id === focusId || e.b.id === focusId);
            const targetOp = focusId ? (isHot ? 0.85 : 0.05) : 0.36;
            e.opacity += (targetOp - e.opacity) * 0.22;

            ctx.beginPath();
            ctx.moveTo(e.a.x, e.a.y);
            ctx.lineTo(e.b.x, e.b.y);
            ctx.strokeStyle = isHot ? pal.accent : pal.border;
            ctx.globalAlpha = e.opacity;
            ctx.lineWidth = (isHot ? 1.75 : 0.9) / Math.max(0.7, Math.sqrt(cam.scale));
            ctx.stroke();

            if (isHot) {
              const dx = e.b.x - e.a.x;
              const dy = e.b.y - e.a.y;
              const d = Math.hypot(dx, dy) || 1;
              const arrowPad = e.b.r + 5;
              const ax = e.b.x - (dx / d) * arrowPad;
              const ay = e.b.y - (dy / d) * arrowPad;
              const ang = Math.atan2(dy, dx);
              const size = 5.2 / Math.max(0.75, Math.sqrt(cam.scale));
              ctx.beginPath();
              ctx.moveTo(ax, ay);
              ctx.lineTo(ax - size * Math.cos(ang - 0.52), ay - size * Math.sin(ang - 0.52));
              ctx.lineTo(ax - size * Math.cos(ang + 0.52), ay - size * Math.sin(ang + 0.52));
              ctx.closePath();
              ctx.fillStyle = pal.accent;
              ctx.fill();
            }
          }
          ctx.globalAlpha = 1;

          // Refined Obsidian-style nodes
          const labelQueue: { n: SimNode; isFocus: boolean; isMatch: boolean; isNeighbor: boolean }[] = [];
          for (let i = 0; i < N; i++) {
            const n = nodes[i];
            const isMatch = Boolean(term && n.task.title.toLowerCase().includes(term));
            const isFocus = focusId === n.id;
            const isNeighbor = Boolean(neighbors && neighbors.has(n.id));
            const dim = Boolean(focusId && !isFocus && !isNeighbor);
            const targetOp = dim ? 0.14 : n.task.status === 'done' ? 0.58 : 1;
            n.opacity += (targetOp - n.opacity) * 0.22;

            ctx.globalAlpha = n.opacity;
            if (isFocus || isMatch) {
              ctx.beginPath();
              ctx.arc(n.x, n.y, n.r + 6, 0, Math.PI * 2);
              ctx.fillStyle = n.task.status === 'done' ? pal.ok : n.color;
              ctx.globalAlpha = n.opacity * 0.16;
              ctx.fill();
              ctx.globalAlpha = n.opacity;
            }

            ctx.beginPath();
            ctx.arc(n.x, n.y, isFocus ? n.r + 1.8 : n.r, 0, Math.PI * 2);
            ctx.fillStyle = n.task.status === 'done' ? pal.ok : n.color;
            ctx.fill();
            ctx.lineWidth = (isFocus || isMatch ? 2 : 1.1) / Math.max(0.75, Math.sqrt(cam.scale));
            ctx.strokeStyle = pal.panel;
            ctx.stroke();

            const wantsLabel =
              isFocus ||
              isMatch ||
              isNeighbor ||
              (!focusId && (cam.scale >= 1.28 || n.deg >= 2));
            if (!dim && wantsLabel) {
              labelQueue.push({ n, isFocus, isMatch, isNeighbor });
            }
          }

          // Collision-free selective pill labels (zero overlapping text soup)
          labelQueue.sort((a, b) => {
            const score = (x: typeof a) =>
              (x.isFocus ? 1000 : 0) + (x.isMatch ? 500 : 0) + (x.isNeighbor ? 200 : 0) + x.n.deg * 10;
            return score(b) - score(a);
          });

          const placed: { x1: number; y1: number; x2: number; y2: number }[] = [];
          const baseFs = Math.max(9.5, Math.min(12, 11 / Math.sqrt(cam.scale)));
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';

          for (let i = 0; i < labelQueue.length; i++) {
            const { n, isFocus, isMatch } = labelQueue[i];
            const label = n.task.title.length > 24 ? `${n.task.title.slice(0, 23)}…` : n.task.title;
            const fs = isFocus ? baseFs * 1.06 : baseFs;
            ctx.font = `${isFocus || isMatch ? '600' : '500'} ${fs}px Vazirmatn, sans-serif`;
            const tw = ctx.measureText(label).width;
            const padX = 6 / Math.max(0.8, Math.sqrt(cam.scale));
            const boxH = fs + 6;
            const boxW = tw + padX * 2;
            const cx = n.x;
            const cy = n.y + n.r + boxH * 0.6 + 4;
            const rect = { x1: cx - boxW / 2, y1: cy - boxH / 2, x2: cx + boxW / 2, y2: cy + boxH / 2 };

            const collides = !isFocus && placed.some(
              (p) => rect.x1 < p.x2 + 4 && rect.x2 > p.x1 - 4 && rect.y1 < p.y2 + 3 && rect.y2 > p.y1 - 3
            );
            if (collides) continue;
            placed.push(rect);

            ctx.globalAlpha = n.opacity * 0.88;
            ctx.fillStyle = pal.panel;
            ctx.beginPath();
            if (typeof ctx.roundRect === 'function') {
              ctx.roundRect(rect.x1, rect.y1, boxW, boxH, boxH / 2);
            } else {
              ctx.rect(rect.x1, rect.y1, boxW, boxH);
            }
            ctx.fill();

            ctx.globalAlpha = n.opacity;
            ctx.fillStyle = pal.text;
            ctx.fillText(label, cx, cy);
          }

          ctx.globalAlpha = 1;
          ctx.restore();
        }
      }
      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
    };
  }, []);

  // Pointer & touch handlers (pan, drag node, pinch-to-zoom, delayed hover card)
  const handleWheel = (e: React.WheelEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const mx = e.clientX - rect.left - rect.width / 2;
    const my = e.clientY - rect.top - rect.height / 2;
    const factor = Math.exp(-e.deltaY * 0.0012);
    const nextScale = Math.min(3.5, Math.max(0.32, targetCamRef.current.scale * factor));
    const ratio = nextScale / targetCamRef.current.scale;
    targetCamRef.current.x = mx - (mx - targetCamRef.current.x) * ratio;
    targetCamRef.current.y = my - (my - targetCamRef.current.y) * ratio;
    targetCamRef.current.scale = nextScale;
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.currentTarget.setPointerCapture?.(e.pointerId);
    pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    if (pointersRef.current.size === 2) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      pinchRef.current = { dist, scale: targetCamRef.current.scale };
      dragNodeRef.current = null;
      isPanningRef.current = false;
      return;
    }

    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    downPosRef.current = { x: e.clientX, y: e.clientY };
    lastPosRef.current = { x: e.clientX, y: e.clientY };

    const hit = pickNode(sx, sy);
    if (hit) {
      dragNodeRef.current = hit;
      alphaRef.current = Math.max(alphaRef.current, 0.28);
      setHoverCard(null);
    } else {
      isPanningRef.current = true;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (pointersRef.current.has(e.pointerId)) {
      pointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (pointersRef.current.size === 2 && pinchRef.current) {
      const pts = Array.from(pointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y) || 1;
      const nextScale = Math.min(3.5, Math.max(0.32, pinchRef.current.scale * (dist / pinchRef.current.dist)));
      targetCamRef.current.scale = nextScale;
      return;
    }

    if (dragNodeRef.current) {
      const dx = (e.clientX - lastPosRef.current.x) / camRef.current.scale;
      const dy = (e.clientY - lastPosRef.current.y) / camRef.current.scale;
      dragNodeRef.current.x += dx;
      dragNodeRef.current.y += dy;
      dragNodeRef.current.vx = 0;
      dragNodeRef.current.vy = 0;
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (isPanningRef.current) {
      const dx = e.clientX - lastPosRef.current.x;
      const dy = e.clientY - lastPosRef.current.y;
      targetCamRef.current.x += dx;
      targetCamRef.current.y += dy;
      camRef.current.x += dx;
      camRef.current.y += dy;
      lastPosRef.current = { x: e.clientX, y: e.clientY };
      return;
    }

    if (e.pointerType !== 'mouse') return;
    const rect = e.currentTarget.getBoundingClientRect();
    const sx = e.clientX - rect.left;
    const sy = e.clientY - rect.top;
    const hit = pickNode(sx, sy);
    const prevId = hoveredIdRef.current;
    hoveredIdRef.current = hit?.id ?? null;
    e.currentTarget.style.cursor = hit ? 'pointer' : 'grab';

    if (hit?.id !== prevId) {
      if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
      if (!hit) {
        setHoverCard(null);
      } else {
        const taskSnap = hit.task;
        const px = Math.min(rect.width - 210, Math.max(12, sx + 14));
        const py = Math.min(rect.height - 110, Math.max(54, sy - 16));
        hoverTimerRef.current = window.setTimeout(() => {
          setHoverCard({ task: taskSnap, x: px, y: py });
        }, 180);
      }
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    pointersRef.current.delete(e.pointerId);
    if (pointersRef.current.size < 2) pinchRef.current = null;

    if (downPosRef.current) {
      const moved = Math.hypot(e.clientX - downPosRef.current.x, e.clientY - downPosRef.current.y);
      if (moved < 6) {
        if (dragNodeRef.current) {
          setSelectedId(dragNodeRef.current.id);
        } else if (isPanningRef.current) {
          setSelectedId(null);
          setHoverCard(null);
        }
      }
    }
    dragNodeRef.current = null;
    isPanningRef.current = false;
    downPosRef.current = null;
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const rect = e.currentTarget.getBoundingClientRect();
    const hit = pickNode(e.clientX - rect.left, e.clientY - rect.top);
    if (hit) {
      const t = hit.task;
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
          label: isFa ? 'شروع تمرکز' : 'Start focus',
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
          id: 'del',
          label: m.tasks.delete,
          icon: <IconTrash size={14} />,
          danger: true,
          dividerBefore: true,
          onSelect: () => onDeleteTask(t),
        },
      ]);
      return;
    }
    onOpenContextMenu(e.clientX, e.clientY, [
      { id: 'new', label: m.tasks.newTask, icon: <IconPlus size={14} />, onSelect: onNewTask },
      { id: 'fit', label: isFa ? 'بازنشانی نما' : 'Reset view', onSelect: resetView },
      { id: 'reheat', label: isFa ? 'چیدمان دوباره' : 'Re-layout', onSelect: reheat },
    ]);
  };

  const selected = tasks.find((t) => t.id === selectedId) ?? null;
  const blockedBySelected = selected ? tasks.filter((t) => t.dependsOn.includes(selected.id)) : [];
  const availablePrereqs = selected
    ? tasks.filter((t) => t.id !== selected.id && !selected.dependsOn.includes(t.id))
    : [];

  return (
    <div className="page-stack">
      <div className="page-head">
        <div>
          <h1>{m.graph.title}</h1>
          <p className="muted">{m.graph.subtitle}</p>
        </div>
        <div className="inline-actions g-head-actions">
          <SlidingTabs
            value={graphMode}
            onChange={(v) => setGraphMode(v as 'all' | 'linked')}
            options={[
              { value: 'all', label: isFa ? `همه (${num(folderFiltered.length, lang)})` : `All (${folderFiltered.length})` },
              { value: 'linked', label: isFa ? `مرتبط (${num(linkedSet.size, lang)})` : `Linked (${linkedSet.size})` },
            ]}
          />
          <CustomSelect
            value={folderFilter}
            onChange={setFolderFilter}
            options={[
              { value: 'all', label: m.graph.allFolders },
              { value: 'none', label: m.tasks.noFolder },
              ...folders.map((f) => ({ value: f.id, label: f.name, color: f.color })),
            ]}
          />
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
          <div ref={shellRef} className="g-canvas-shell g-force-shell">
            <canvas
              ref={canvasRef}
              className="g-force-canvas"
              onWheel={handleWheel}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerLeave={() => {
                hoveredIdRef.current = null;
                if (hoverTimerRef.current) window.clearTimeout(hoverTimerRef.current);
                setHoverCard(null);
              }}
              onContextMenu={handleContextMenu}
            />

            <div className="g-toolbar">
              <button type="button" className="g-tb-btn" onClick={() => zoomBy(0.84)} aria-label="Zoom out">−</button>
              <span className="g-tb-zoom mono">{zoomPct}%</span>
              <button type="button" className="g-tb-btn" onClick={() => zoomBy(1.18)} aria-label="Zoom in">+</button>
              <span className="g-tb-sep" />
              <button type="button" className="g-tb-btn text" onClick={resetView}>{isFa ? 'فیت' : 'Fit'}</button>
              <button type="button" className="g-tb-btn text" onClick={reheat}>{isFa ? 'چیدمان' : 'Relax'}</button>
              <button
                type="button"
                className={`g-tb-btn text ${floating ? 'is-on' : ''}`}
                onClick={() => setFloating((v) => !v)}
              >
                {isFa ? 'شناور' : 'Float'}
              </button>
            </div>

            <div className="g-search-pill">
              <IconSearch size={13} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={isFa ? 'یافتن کار…' : 'Find task…'}
              />
            </div>

            <div className="g-hud mono">
              {num(visible.length, lang)} {isFa ? 'گره' : 'nodes'} · {num(edgesRef.current.length, lang)} {isFa ? 'پیوند' : 'links'}
            </div>

            {hoverCard && (
              <div
                className="g-hover-card"
                style={{ left: hoverCard.x, top: hoverCard.y }}
                aria-hidden="true"
              >
                <div className="g-hc-title" dir="auto">{hoverCard.task.title}</div>
                <div className="g-hc-meta mono">
                  <span>E{num(hoverCard.task.energy, lang)} · {num(hoverCard.task.estimate, lang)}m</span>
                  <span>{hoverCard.task.status === 'done' ? (isFa ? 'انجام‌شده' : 'Done') : (isFa ? 'باز' : 'Open')}</span>
                </div>
              </div>
            )}

            {selected && (
              <div className="g-mobile-card" role="region" aria-label={selected.title}>
                <div className="g-mc-head">
                  <div className="g-mc-title-wrap">
                    <span className="g-mc-dot" style={{ background: folderOf(selected.folderId)?.color ?? 'var(--accent)' }} />
                    <strong dir="auto">{selected.title}</strong>
                  </div>
                  <button type="button" className="icon-btn sm" onClick={() => setSelectedId(null)} aria-label="Close">
                    <IconClose size={14} />
                  </button>
                </div>
                <div className="g-mc-actions">
                  <span className="chip mono">E{num(selected.energy, lang)} · {num(selected.estimate, lang)}m</span>
                  <button type="button" className="btn sm" onClick={() => onToggleDone(selected)}>
                    <IconCheck size={13} />
                    <span>{selected.status === 'done' ? (isFa ? 'باز' : 'Open') : (isFa ? 'انجام' : 'Done')}</span>
                  </button>
                  <button type="button" className="btn sm" onClick={() => onFocusTask(selected)}>
                    <IconFocus size={13} />
                    <span>{isFa ? 'تمرکز' : 'Focus'}</span>
                  </button>
                  <button type="button" className="btn primary sm" onClick={() => onEditTask(selected)}>
                    <IconEdit size={13} />
                    <span>{m.tasks.editTask}</span>
                  </button>
                </div>
              </div>
            )}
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

                <div className="g-insp-sec">
                  <span className="muted g-sec-label">{m.graph.dependsOn}</span>
                  {selected.dependsOn.length === 0 ? (
                    <span className="muted">—</span>
                  ) : (
                    <div className="g-chip-list">
                      {selected.dependsOn.map((depId) => {
                        const dep = tasks.find((t) => t.id === depId);
                        if (!dep) return null;
                        return (
                          <button
                            key={depId}
                            type="button"
                            className="chip"
                            onClick={() => onToggleDependency(selected.id, depId)}
                            title={isFa ? 'حذف وابستگی' : 'Remove dependency'}
                          >
                            <span dir="auto">{dep.title}</span>
                            <IconClose size={11} />
                          </button>
                        );
                      })}
                    </div>
                  )}
                  {availablePrereqs.length > 0 && (
                    <div className="g-add-dep">
                      <CustomSelect
                        value={linkTarget}
                        onChange={setLinkTarget}
                        placeholder={isFa ? 'افزودن پیش‌نیاز' : 'Add prerequisite'}
                        options={[
                          { value: '', label: isFa ? 'افزودن پیش‌نیاز' : 'Add prerequisite' },
                          ...availablePrereqs.map((t) => ({ value: t.id, label: t.title })),
                        ]}
                      />
                      <button
                        type="button"
                        className="btn sm primary"
                        disabled={!linkTarget}
                        onClick={() => {
                          if (!linkTarget) return;
                          onToggleDependency(selected.id, linkTarget);
                          setLinkTarget('');
                        }}
                      >
                        <IconPlus size={13} />
                      </button>
                    </div>
                  )}
                </div>

                <div className="g-insp-sec">
                  <span className="muted g-sec-label">{m.graph.blocks}</span>
                  {blockedBySelected.length === 0 ? (
                    <span className="muted">—</span>
                  ) : (
                    <div className="g-chip-list">
                      {blockedBySelected.map((b) => (
                        <button
                          key={b.id}
                          type="button"
                          className="chip"
                          onClick={() => setSelectedId(b.id)}
                        >
                          <span dir="auto">{b.title}</span>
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
