import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { Client } from '@stomp/stompjs';
import type { DrawMsg, History, Participant, Point, Role, ServerMsg, Stroke, Tool } from './types';
import { isShape } from './types';
import { copyText, uid, wsUrl } from './net';
import { saveBoardToFile, readBoardFile } from './boardFile';

const BUILD = 'v27';

const SWATCHES = ['#f2f7f4', '#ffd166', '#35d0ba', '#ff5d8f', '#4cc9f0', '#8ac926', '#ef476f', '#22332c'];

const THEMES = {
  slate:     { bg: '#0e1f1a', grid: 'rgba(242,247,244,.10)' },
  paper:     { bg: '#f7f3ea', grid: 'rgba(34,51,44,.12)' },
  blueprint: { bg: '#0b2540', grid: 'rgba(76,201,240,.16)' },
  plain:     { bg: '#ffffff', grid: 'transparent' },
} as const;
type ThemeKey = keyof typeof THEMES;

const TOOLS: { id: Tool; label: string; icon: string; key: string }[] = [
  { id: 'pen',              label: 'Мел',             icon: '✏️', key: 'P' },
  { id: 'marker',           label: 'Маркер',          icon: '🖍️', key: 'M' },
  { id: 'eraser',           label: 'Ластик',          icon: '🧽', key: 'E' },
  { id: 'line',             label: 'Линия',           icon: '╱',  key: 'L' },
  { id: 'dashLine',         label: 'Пунктир',         icon: '┈', key: 'D' },
  { id: 'rect',             label: 'Прямоугольник',   icon: '▭',  key: 'R' },
  { id: 'ellipse',          label: 'Эллипс',          icon: '◯',  key: 'O' },
  { id: 'triangle',         label: 'Треугольник',     icon: '△', key: 'T' },
  { id: 'parallelogram',    label: 'Параллелограмм',  icon: '▱', key: 'A' },
  { id: 'box',              label: 'Параллелепипед',  icon: '',   key: 'B' },
  { id: 'cylinder',         label: 'Цилиндр',         icon: '',   key: 'U' },
  { id: 'cone',             label: 'Конус',           icon: '',   key: 'C' },
  { id: 'pyramid',          label: 'Пирамида',        icon: '',   key: 'Y' },
  { id: 'sphere',           label: 'Шар',             icon: '',   key: 'S' },
  { id: 'triPyramid',       label: 'Пирамида (треуг.)',     icon: '', key: '5' },
  { id: 'hexPyramid',       label: 'Пирамида (шест.)',      icon: '', key: '6' },
  { id: 'obliqueCone',      label: 'Накл. конус',           icon: '', key: '1' },
  { id: 'obliqueBox',       label: 'Накл. параллелепипед',  icon: '', key: '2' },
  { id: 'obliqueCylinder',  label: 'Накл. цилиндр',         icon: '', key: '3' },
  { id: 'obliquePyramid',   label: 'Накл. пирамида',        icon: '', key: '4' },
  { id: 'label',            label: 'Точка с подписью',      icon: '', key: 'N' },
  { id: 'hand',             label: 'Рука',            icon: '✋', key: 'H' },
];

const SOLIDS = new Set<Tool>([
  'box', 'cylinder', 'cone', 'pyramid', 'sphere',
  'triPyramid', 'hexPyramid',
  'obliqueCone', 'obliqueBox', 'obliqueCylinder', 'obliquePyramid',
]);

const SVG_ICONS = new Set<Tool>([...SOLIDS, 'label']);

const LINE_TOOLS: Tool[] = ['line', 'dashLine'];

const FLAT: Tool[] = ['triangle', 'rect', 'ellipse', 'parallelogram'];

const STRAIGHT_SOLIDS: Tool[] = ['triPyramid', 'pyramid', 'hexPyramid', 'box', 'cylinder', 'cone', 'sphere'];

const OBLIQUE_SOLIDS: Tool[] = ['obliqueCone', 'obliqueBox', 'obliqueCylinder', 'obliquePyramid'];

function rgba(hex: string, a: number) {
  const h = hex.replace('#', '');
  const full = h.length === 3 ? h.split('').map((c) => c + c).join('') : h;
  const n = parseInt(full, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

const clampZoom = (z: number) => Math.min(3, Math.max(0.4, z));

function SolidIcon({ kind }: { kind: string }) {
  const c = { fill: 'none', stroke: 'currentColor', strokeWidth: 1.4 } as const;
  const d = { ...c, strokeDasharray: '3 2' } as const;
  switch (kind) {
    case 'box':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M5 9 H15 V20 H5 Z M5 9 L9 5 H19 L15 9 M15 20 L19 16 V5" />
        <path {...d} d="M9 5 V16 H19 M5 20 L9 16" /></svg>;
    case 'cylinder':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <ellipse {...c} cx="12" cy="7" rx="7" ry="3" />
        <path {...c} d="M5 7 V17 M19 7 V17 M5 17 A7 3 0 0 0 19 17" />
        <path {...d} d="M5 17 A7 3 0 0 1 19 17" /></svg>;
    case 'cone':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M12 3 L5 18 A7 3 0 0 0 19 18 Z" />
        <path {...d} d="M5 18 A7 3 0 0 1 19 18" /></svg>;
    case 'pyramid':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M12 3 L4 17 L12 20 L20 17 Z M12 3 L12 20" />
        <path {...d} d="M4 17 L12 14 L20 17 M12 3 L12 14" /></svg>;
    case 'sphere':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <circle {...c} cx="12" cy="12" r="8" />
        <path {...c} d="M4 12 A8 3 0 0 0 20 12" />
        <path {...d} d="M4 12 A8 3 0 0 1 20 12" /></svg>;
    case 'obliqueCone':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M9 3 L5 18 A7 3 0 0 0 19 18 Z" />
        <path {...d} d="M5 18 A7 3 0 0 1 19 18" /></svg>;
    case 'obliqueCylinder':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <ellipse {...c} cx="14" cy="7" rx="6" ry="3" />
        <path {...c} d="M8 7 L6 17 M20 7 L18 17 M6 17 A6 3 0 0 0 18 17" />
        <path {...d} d="M6 17 A6 3 0 0 1 18 17" /></svg>;
    case 'obliquePyramid':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M9 3 L4 17 L12 20 L20 17 Z M9 3 L12 20" />
        <path {...d} d="M4 17 L12 14 L20 17 M9 3 L12 14" /></svg>;
    case 'obliqueBox':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M9 9 H19 L17 20 H7 Z M9 9 L13 5 H23 L19 9 M17 20 L23 16 V5" />
        <path {...d} d="M13 5 L11 16 H23 M7 20 L11 16" /></svg>;
    case 'label':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <circle cx="8" cy="16" r="2.6" fill="currentColor" stroke="none" />
        <text x="12" y="12" fontSize="11" fill="currentColor" stroke="none">A</text>
      </svg>;
    case 'triPyramid':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M12 3 L6 19 M12 3 L18 19 M6 19 L18 19" />
        <path {...d} d="M18 19 L12 14 L6 19 M12 3 L12 14" /></svg>;
    case 'hexPyramid':
      return <svg width="18" height="18" viewBox="0 0 24 24">
        <path {...c} d="M12 3 L5 16 M12 3 L8 18 M12 3 L16 18 M12 3 L19 16 M5 16 L8 18 L16 18 L19 16" />
        <path {...d} d="M19 16 L16 14 L8 14 L5 16 M12 3 L8 14 M12 3 L16 14" /></svg>;
    default:
      return null;
  }
}

export default function Board({ name, role }: { name: string; role: Role }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const layerRef = useRef<HTMLCanvasElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);
  const strokesRef = useRef<Stroke[]>([]);
  const activeRef = useRef<Stroke | null>(null);
  const ownedRef = useRef<Set<string>>(new Set());
  const bufferRef = useRef<Point[]>([]);
  const clientRef = useRef<Client | null>(null);
  const offsetRef = useRef({ x: 0, y: 0 });
  const panRef = useRef<{ sx: number; sy: number; ox: number; oy: number } | null>(null);
  const eraserCursorRef = useRef<HTMLDivElement | null>(null);
  const pendingLoadRef = useRef<{ strokes: Stroke[] } | null>(null);

  const [connected, setConnected] = useState(false);
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#ffd166');
  const [width, setWidth] = useState(4);
  const [opacity, setOpacity] = useState(1);
  const [grid, setGrid] = useState(true);
  const [theme, setTheme] = useState<ThemeKey>('slate');
  const [zoom, setZoom] = useState(1);
  const [armClear, setArmClear] = useState(false);
  const [people, setPeople] = useState<Participant[]>([]);
  const [hist, setHist] = useState<History>({ canUndo: false, canRedo: false });
  const [toast, setToast] = useState('');
  const [help, setHelp] = useState(false);
  const [labelText, setLabelText] = useState('');
  const [flatTool, setFlatTool] = useState<Tool>('triangle');
  const [flatMenu, setFlatMenu] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; left: number } | null>(null);
  const splitRef = useRef<HTMLDivElement | null>(null);
  const [solidTool, setSolidTool] = useState<Tool>('triPyramid');
  const [solidMenu, setSolidMenu] = useState(false);
  const [solidPos, setSolidPos] = useState<{ top: number; left: number } | null>(null);
  const solidRef = useRef<HTMLDivElement | null>(null);
  const [obliqueTool, setObliqueTool] = useState<Tool>('obliqueCone');
  const [obliqueMenu, setObliqueMenu] = useState(false);
  const [obliquePos, setObliquePos] = useState<{ top: number; left: number } | null>(null);
  const obliqueRef = useRef<HTMLDivElement | null>(null);
  const [lineTool, setLineTool] = useState<Tool>('line');
  const [lineMenu, setLineMenu] = useState(false);
  const [linePos, setLinePos] = useState<{ top: number; left: number } | null>(null);
  const lineRef = useRef<HTMLDivElement | null>(null);

  const viewRef = useRef({ zoom, grid, theme });
  viewRef.current = { zoom, grid, theme };
  const toolRef = useRef(tool);
  toolRef.current = tool;

  const nextLabel = () => {
  const used = new Set(
      strokesRef.current
        .filter((s) => s.tool === 'label' && typeof s.text === 'string' && /^[A-Z]$/.test(s.text))
        .map((s) => s.text),
    );
    for (let i = 0; i < 26; i++) {
      const ch = String.fromCharCode(65 + i);
      if (!used.has(ch)) return ch;
    }
    return 'A' + (used.size + 1);
};

  const say = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast(''), 2200);
  }, []);

  const updateCursor = (e: React.PointerEvent) => {
    const el = eraserCursorRef.current; const c = canvasRef.current;
    if (!el || !c) return;
    if (toolRef.current !== 'eraser') { el.style.display = 'none'; return; }
    const r = c.getBoundingClientRect();
    const size = width * 2.5 * zoom;
    el.style.display = 'block';
    el.style.width = size + 'px';
    el.style.height = size + 'px';
    el.style.left = (e.clientX - r.left - size / 2) + 'px';
    el.style.top = (e.clientY - r.top - size / 2) + 'px';
  };

  const hideCursor = () => {
    const el = eraserCursorRef.current;
    if (el) el.style.display = 'none';
  };

  const drawSolid = (ctx: CanvasRenderingContext2D, kind: Tool, a: Point, b: Point) => {
    const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
    const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
    const W = x1 - x0, H = y1 - y0;
    if (W < 2 || H < 2) return;
    const cx = (x0 + x1) / 2;
    const oblique = kind.startsWith('oblique');
    const shape = oblique ? kind.substring(7).toLowerCase() : kind;
    const TWO = Math.PI * 2, HALF = Math.PI;
    const seg = (ax: number, ay: number, bx: number, by: number, hidden = false) => {
      ctx.beginPath(); ctx.setLineDash(hidden ? [6, 4] : []);
      ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke(); ctx.setLineDash([]);
    };
    const ell = (ex: number, ey: number, rx: number, ry: number, s0: number, s1: number, hidden = false) => {
      ctx.beginPath(); ctx.setLineDash(hidden ? [6, 4] : []);
      ctx.ellipse(ex, ey, rx, ry, 0, s0, s1); ctx.stroke(); ctx.setLineDash([]);
    };

    if (shape === 'box') {
      const k = oblique ? 0.3 : 0;                 // сдвиг боковых рёбер у наклонного
      const ew = W - H * k;
      const dx = ew * 0.32, dy = H * 0.22;
      const S = (x: number, y: number): [number, number] => [x + (y1 - y) * k, y];
      const L = (ax: number, ay: number, bx: number, by: number, hidden = false) => {
        const [p, q] = S(ax, ay); const [r, s2] = S(bx, by);
        seg(p, q, r, s2, hidden);
      };
      const fx0 = x0, fy0 = y0 + dy, fx1 = x0 + ew - dx, fy1 = y1;
      const bx0 = fx0 + dx, by0 = fy0 - dy, bx1 = fx1 + dx, by1 = fy1 - dy;
      L(fx0, fy0, fx1, fy0); L(fx1, fy0, fx1, fy1); L(fx1, fy1, fx0, fy1); L(fx0, fy1, fx0, fy0);
      L(bx0, by0, bx1, by0); L(bx1, by0, bx1, by1);
      L(fx0, fy0, bx0, by0); L(fx1, fy0, bx1, by0); L(fx1, fy1, bx1, by1);
      L(bx0, by0, bx0, by1, true); L(bx0, by1, bx1, by1, true); L(fx0, fy1, bx0, by1, true);
    } else if (shape === 'cylinder') {
      const slant = oblique ? W * 0.25 : 0;        // наклон оси
      const rx = (W - slant) / 2, ry = Math.max(6, rx * 0.32);
      const botCx = x0 + rx, topCx = x0 + slant + rx;
      const topY = y0 + ry, botY = y1 - ry;
      ell(topCx, topY, rx, ry, 0, TWO);
      seg(topCx - rx, topY, botCx - rx, botY);
      seg(topCx + rx, topY, botCx + rx, botY);
      ell(botCx, botY, rx, ry, 0, HALF);
      ell(botCx, botY, rx, ry, HALF, TWO, true);
    } else if (shape === 'cone') {
      const rx = W / 2, ry = Math.max(6, rx * 0.3);
      const baseY = y1 - ry;
      const apexX = oblique ? x0 + W * 0.28 : cx;  // вершина смещена только у наклонного
      seg(apexX, y0, cx - rx, baseY);
      seg(apexX, y0, cx + rx, baseY);
      ell(cx, baseY, rx, ry, 0, HALF);
      ell(cx, baseY, rx, ry, HALF, TWO, true);
    } else if (shape === 'pyramid') {
      const dx2 = W * 0.32, dy2 = H * 0.22;
      const F1 = { x: x0, y: y1 }, F2 = { x: x1 - dx2, y: y1 };
      const B2 = { x: x1, y: y1 - dy2 }, B1 = { x: x0 + dx2, y: y1 - dy2 };
      const A = { x: oblique ? x0 + W * 0.28 : cx, y: y0 };
      seg(F1.x, F1.y, F2.x, F2.y); seg(F2.x, F2.y, B2.x, B2.y);
      seg(B2.x, B2.y, B1.x, B1.y, true); seg(B1.x, B1.y, F1.x, F1.y, true);
      seg(A.x, A.y, F1.x, F1.y); seg(A.x, A.y, F2.x, F2.y); seg(A.x, A.y, B2.x, B2.y);
      seg(A.x, A.y, B1.x, B1.y, true);
    } else if (shape === 'triPyramid') {
      const L = { x: x0 + W * 0.06, y: y1 };          // передняя левая вершина
      const R = { x: x1 - W * 0.06, y: y1 };          // передняя правая вершина
      const B = { x: cx, y: y1 - H * 0.30 };          // задняя вершина (в глубине)
      const S = { x: cx, y: y0 };                     // вершина пирамиды
      seg(L.x, L.y, R.x, R.y);                        // переднее ребро основания
      seg(R.x, R.y, B.x, B.y, true);                  // задние рёбра основания — штрих
      seg(B.x, B.y, L.x, L.y, true);
      seg(S.x, S.y, L.x, L.y);                        // передние боковые рёбра
      seg(S.x, S.y, R.x, R.y);
      seg(S.x, S.y, B.x, B.y, true);                  // заднее боковое ребро — штрих
    } else if (shape === 'hexPyramid') {
      const yb = y1 - H * 0.16;
      const rx = W / 2, ry = H * 0.16;
      const pts: { x: number; y: number; back: boolean }[] = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        pts.push({ x: cx + rx * Math.cos(a), y: yb + ry * Math.sin(a), back: Math.sin(a) < -0.01 });
      }
      for (let i = 0; i < 6; i++) {
        const p = pts[i], q = pts[(i + 1) % 6];
        seg(p.x, p.y, q.x, q.y, p.back || q.back);
      }
      const S = { x: cx, y: y0 };
      for (const p of pts) seg(S.x, S.y, p.x, p.y, p.back);
    } else if (shape === 'sphere') {
      const r = Math.min(W, H) / 2, cy = (y0 + y1) / 2;
      ctx.beginPath(); ctx.arc(cx, cy, r, 0, TWO); ctx.stroke();
      const ry = Math.max(4, r * 0.32);
      ell(cx, cy, r, ry, 0, HALF);
      ell(cx, cy, r, ry, HALF, TWO, true);
    }
  };

  const drawStroke = (ctx: CanvasRenderingContext2D, s: Stroke, w: number, h: number) => {
    if (!s.points.length) return;
    const P = (p: Point) => ({ x: p.x * w, y: p.y * h });

    if (s.tool === 'eraser') {
      ctx.globalCompositeOperation = 'destination-out';
      ctx.fillStyle = 'rgba(0,0,0,1)';
      const size = s.width, half = size / 2;
      const stamp = (x: number, y: number) => ctx.fillRect(x - half, y - half, size, size);
      const pts = s.points.map(P);
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        stamp(a.x, a.y);
        if (i > 0) {
          const b = pts[i - 1];
          const dist = Math.hypot(a.x - b.x, a.y - b.y);
          const steps = Math.max(1, Math.ceil(dist / (half || 1)));
          for (let k = 1; k < steps; k++) {
            const t = k / steps;
            stamp(b.x + (a.x - b.x) * t, b.y + (a.y - b.y) * t);
          }
        }
      }
      ctx.globalCompositeOperation = 'source-over';
      return;
    }

    if (s.tool === 'label') {
      const p = P(s.points[0]);
      const r = Math.max(2.5, s.width * 0.75);
      const size = 12 + s.width * 2;
      ctx.globalCompositeOperation = 'source-over';
      ctx.fillStyle = s.color;
      ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, Math.PI * 2); ctx.fill();
      ctx.font = `600 ${size}px "Space Grotesk", system-ui, sans-serif`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(s.text || '', p.x + r + 4, p.y - r - 2);
      return;
    }

    ctx.globalCompositeOperation = 'source-over';
    ctx.strokeStyle = s.color;
    ctx.lineWidth = s.width;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';

    if (isShape(s.tool) && s.points.length >= 2) {
      const a = P(s.points[0]), b = P(s.points[1]);
      if (SOLIDS.has(s.tool)) { drawSolid(ctx, s.tool, a, b); return; }
      const x0 = Math.min(a.x, b.x), x1 = Math.max(a.x, b.x);
      const y0 = Math.min(a.y, b.y), y1 = Math.max(a.y, b.y);
      const W = x1 - x0, cx = (x0 + x1) / 2;
      ctx.beginPath();
      if (s.tool === 'line') { ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); }
      else if (s.tool === 'dashLine') {
        ctx.setLineDash([10, 6]);
        ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y);
        ctx.stroke();
        ctx.setLineDash([]);
        return;
      }
      else if (s.tool === 'rect') ctx.rect(x0, y0, W, y1 - y0);
      else if (s.tool === 'triangle') { ctx.moveTo(cx, y0); ctx.lineTo(x0, y1); ctx.lineTo(x1, y1); ctx.closePath(); }
      else if (s.tool === 'parallelogram') {
        const sk = W * 0.25;
        ctx.moveTo(x0 + sk, y0); ctx.lineTo(x1, y0); ctx.lineTo(x1 - sk, y1); ctx.lineTo(x0, y1); ctx.closePath();
      }
      else ctx.ellipse(cx, (y0 + y1) / 2, W / 2, (y1 - y0) / 2, 0, 0, Math.PI * 2);
      ctx.stroke();
      return;
    }

    ctx.beginPath();
    s.points.forEach((p, i) => { const q = P(p); if (i) ctx.lineTo(q.x, q.y); else ctx.moveTo(q.x, q.y); });
    if (s.points.length === 1) { const q = P(s.points[0]); ctx.lineTo(q.x + 0.01, q.y); }
    ctx.stroke();
  };

  const paint = useCallback((ctx: CanvasRenderingContext2D, w: number, h: number, dpr: number) => {
    const { zoom, grid, theme } = viewRef.current;
    const th = THEMES[theme];
    const off = offsetRef.current;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = th.bg;
    ctx.fillRect(0, 0, w * dpr, h * dpr);

    const t = dpr * zoom;
    const tx = dpr * ((w - w * zoom) / 2 + off.x);
    const ty = dpr * ((h - h * zoom) / 2 + off.y);
    ctx.setTransform(t, 0, 0, t, tx, ty);

    if (grid && th.grid !== 'transparent') {
      const step = 48;
      const left = -tx / t, top = -ty / t, right = (w * dpr - tx) / t, bottom = (h * dpr - ty) / t;
      ctx.strokeStyle = th.grid; ctx.lineWidth = 1 / zoom;
      ctx.beginPath();
      for (let x = Math.floor(left / step) * step; x <= right; x += step) { ctx.moveTo(x, top); ctx.lineTo(x, bottom); }
      for (let y = Math.floor(top / step) * step; y <= bottom; y += step) { ctx.moveTo(left, y); ctx.lineTo(right, y); }
      ctx.stroke();
    }

    let layer = layerRef.current;
    if (!layer) { layer = document.createElement('canvas'); layerRef.current = layer; }
    if (layer.width !== w * dpr || layer.height !== h * dpr) { layer.width = w * dpr; layer.height = h * dpr; }
    const lctx = layer.getContext('2d')!;
    lctx.setTransform(1, 0, 0, 1, 0, 0);
    lctx.clearRect(0, 0, layer.width, layer.height);
    lctx.setTransform(t, 0, 0, t, tx, ty);
    for (const s of strokesRef.current) drawStroke(lctx, s, w, h);

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(layer, 0, 0);
  }, []);

  const redraw = useCallback(() => {
    const c = canvasRef.current; if (!c) return;
    const ctx = c.getContext('2d'); if (!ctx) return;
    paint(ctx, c.clientWidth, c.clientHeight, window.devicePixelRatio || 1);
  }, [paint]);

  useEffect(() => { redraw(); }, [theme, grid, zoom, redraw]);

  useEffect(() => { if (tool !== 'eraser') hideCursor(); }, [tool]);

  useEffect(() => {
    const wrap = wrapRef.current, c = canvasRef.current;
    if (!wrap || !c) return;
    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      c.width = Math.round(wrap.clientWidth * dpr);
      c.height = Math.round(wrap.clientHeight * dpr);
      redraw();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    const wheel = (e: WheelEvent) => {
      e.preventDefault();
      setZoom((z) => clampZoom(z * (e.deltaY < 0 ? 1.1 : 0.9)));
    };
    c.addEventListener('wheel', wheel, { passive: false });
    return () => { ro.disconnect(); c.removeEventListener('wheel', wheel); };
  }, [redraw]);

  useEffect(() => {
    const client = new Client({
      brokerURL: wsUrl(), // больше никакого localhost: адрес берётся из location
      reconnectDelay: 2000,
      onConnect: () => {
        setConnected(true);
        client.subscribe('/topic/board', (m) => {
          const msg: ServerMsg = JSON.parse(m.body);
          if (msg.type === 'snapshot') {
            if (pendingLoadRef.current) return;   // наша загрузка ещё не отправлена — чужой snapshot не принимаем
            const incoming = msg.payload as Stroke[];
            const active = activeRef.current;
            strokesRef.current = incoming;
            if (active && !incoming.some((s) => s.id === active.id)) strokesRef.current.push(active);
            redraw();
          } else if (msg.type === 'presence') {
            setPeople(msg.payload as Participant[]);
          } else if (msg.type === 'history') {
            setHist(msg.payload as History);
          } else if (msg.type === 'stroke') {
            const d = msg.payload as DrawMsg;
            if (ownedRef.current.has(d.strokeId)) return;
            let s = strokesRef.current.find((x) => x.id === d.strokeId);
            if (!s) {
              s = { id: d.strokeId, role: d.role, color: d.color, width: d.width, tool: d.tool, text: d.text, points: [] };
              strokesRef.current.push(s);
            }
            if (isShape(d.tool)) s.points = d.points;
            else s.points.push(...d.points);
            redraw();
          }
        });
        if (pendingLoadRef.current) {
          client.publish({ destination: '/app/load', body: JSON.stringify(pendingLoadRef.current) });
          pendingLoadRef.current = null;
        }
        client.publish({ destination: '/app/join', body: JSON.stringify({ name, role }) });
        client.publish({ destination: '/app/sync', body: '{}' });
      },
      onWebSocketClose: () => setConnected(false),
      onStompError: (frame) => {
        say('Сервер отклонил сообщение: ' + (frame.headers['message'] || 'ошибка'));
      },
      onDisconnect: () => setConnected(false),
    });
    client.activate();
    clientRef.current = client;
    return () => { client.deactivate(); };
  }, [redraw, name, role]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA') return;
      const k = e.key.toLowerCase();
      if ((e.ctrlKey || e.metaKey) && k === 'z') {
        e.preventDefault();
        clientRef.current?.publish({ destination: e.shiftKey ? '/app/redo' : '/app/undo', body: '{}' });
        return;
      }
      if ((e.ctrlKey || e.metaKey) && k === 'y') {
        e.preventDefault();
        clientRef.current?.publish({ destination: '/app/redo', body: '{}' });
        return;
      }
      const t = TOOLS.find((x) => x.key.toLowerCase() === k);
      if (t) { setTool(t.id); return; }
      if (k === 'g') setGrid((v) => !v);
      if (k === '[') setWidth((w) => Math.max(1, w - 1));
      if (k === ']') setWidth((w) => Math.min(24, w + 1));
      if (k === '+' || k === '=') setZoom((z) => clampZoom(z + 0.2));
      if (k === '-') setZoom((z) => clampZoom(z - 0.2));
      if (k === '0') { setZoom(1); offsetRef.current = { x: 0, y: 0 }; redraw(); }
      if (k === '?') setHelp((v) => !v);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [redraw]);

  useEffect(() => { if (FLAT.includes(tool)) setFlatTool(tool); }, [tool]);

  useEffect(() => { if (STRAIGHT_SOLIDS.includes(tool)) setSolidTool(tool); }, [tool]);

  useEffect(() => { if (OBLIQUE_SOLIDS.includes(tool)) setObliqueTool(tool); }, [tool]);

  useEffect(() => {
    if (!flatMenu && !solidMenu && !obliqueMenu && !lineMenu) return;
    const onDown = (e: MouseEvent) => {
      const t = e.target as Node;
      if (flatMenu && splitRef.current && !splitRef.current.contains(t)) setFlatMenu(false);
      if (solidMenu && solidRef.current && !solidRef.current.contains(t)) setSolidMenu(false);
      if (obliqueMenu && obliqueRef.current && !obliqueRef.current.contains(t)) setObliqueMenu(false);
      if (lineMenu && lineRef.current && !lineRef.current.contains(t)) setLineMenu(false);
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, [flatMenu, solidMenu, obliqueMenu, lineMenu]);

  useEffect(() => {
    const onResize = () => { setFlatMenu(false); setSolidMenu(false); setObliqueMenu(false); setLineMenu(false); };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  //синхронизация с хоткеем D:
  useEffect(() => { if (LINE_TOOLS.includes(tool)) setLineTool(tool); }, [tool]);



  const toWorld = (e: React.PointerEvent): Point => {
    const c = canvasRef.current!;
    const r = c.getBoundingClientRect();
    const { zoom } = viewRef.current;
    const off = offsetRef.current;
    const wx = (e.clientX - r.left - (r.width - r.width * zoom) / 2 - off.x) / zoom;
    const wy = (e.clientY - r.top - (r.height - r.height * zoom) / 2 - off.y) / zoom;
    return { x: wx / r.width, y: wy / r.height };
  };

  const flush = () => {
    const s = activeRef.current;
    if (!s) return;
    const points = s.tool === 'label' || isShape(s.tool) ? [...s.points] : bufferRef.current;
    if (!points.length) return;
    clientRef.current?.publish({
      destination: '/app/draw',
      body: JSON.stringify({ strokeId: s.id, role, color: s.color, width: s.width, tool: s.tool, text: s.text, points }),
    });
    if (!isShape(s.tool) && s.tool !== 'label') bufferRef.current = [];
  };

  const down = (e: React.PointerEvent) => {
    (e.target as Element).setPointerCapture(e.pointerId);
    if (toolRef.current === 'hand') {
      panRef.current = { sx: e.clientX, sy: e.clientY, ox: offsetRef.current.x, oy: offsetRef.current.y };
      return;
    }
    if (toolRef.current === 'label') {
      const p = toWorld(e);
      const stroke: Stroke = {
        id: uid(), role, color, width, tool: 'label',
        text: labelText.trim() || nextLabel(),
        points: [p],
      };
      strokesRef.current.push(stroke);
      activeRef.current = stroke;
      ownedRef.current.add(stroke.id);
      bufferRef.current = [];
      redraw();
      return;
    }
    const p = toWorld(e);
    const t = toolRef.current;
    const col = t === 'eraser' ? 'rgba(0,0,0,1)' : rgba(color, t === 'marker' ? Math.min(1, opacity * 0.45) : opacity);
    const wd = t === 'eraser' ? width * 2.5 : t === 'marker' ? width * 3 : width;
    const stroke: Stroke = {
      id: uid(), role, color: col, width: wd, tool: t,
      points: isShape(t) ? [p, p] : [p],
    };
    strokesRef.current.push(stroke);
    activeRef.current = stroke;
    ownedRef.current.add(stroke.id);
    bufferRef.current = [p];
    redraw();
  };

  const move = (e: React.PointerEvent) => {
    updateCursor(e);
    if (activeRef.current?.tool === 'label') return;
    if (panRef.current) {
      offsetRef.current = {
        x: panRef.current.ox + (e.clientX - panRef.current.sx),
        y: panRef.current.oy + (e.clientY - panRef.current.sy),
      };
      redraw();
      return;
    }
    const s = activeRef.current;
    if (!s) return;
    const p = toWorld(e);
    if (isShape(s.tool)) s.points = [s.points[0], p];
    else { s.points.push(p); bufferRef.current.push(p); }
    redraw();
    if (isShape(s.tool) || bufferRef.current.length >= 4) flush();
  };

  const up = () => {
    if (panRef.current) { panRef.current = null; return; }
    flush();
    const s = activeRef.current;
    if (s) clientRef.current?.publish({ destination: '/app/end', body: JSON.stringify({ strokeId: s.id }) });
    activeRef.current = null;
    redraw();
  };

  const doClear = () => {
    if (!armClear) { setArmClear(true); window.setTimeout(() => setArmClear(false), 2500); return; }
    clientRef.current?.publish({ destination: '/app/clear', body: '{}' });
    setArmClear(false);
    say('Доска очищена — undo вернёт всё обратно');
  };

  const saveBoard = async () => {
    const result = await saveBoardToFile(strokesRef.current, { theme, grid });
    if (result === 'picked') say('Доска сохранена в выбранную папку');
    else if (result === 'cancelled') say('Сохранение отменено');
    else say('Файл доски сохранён (папка загрузок браузера)');
  };

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    e.target.value = '';
    if (!f) return;
    try {
      const bf = await readBoardFile(f);
      strokesRef.current = bf.strokes;          // применяем локально СРАЗУ, независимо от связи
      redraw();
      const payload = { strokes: bf.strokes };
      if (clientRef.current?.connected) {
        clientRef.current.publish({ destination: '/app/load', body: JSON.stringify(payload) });
        pendingLoadRef.current = null;
      } else {
        pendingLoadRef.current = payload;       // связь вернётся — отправим из onConnect
      }
      if (bf.view.theme in THEMES) setTheme(bf.view.theme as ThemeKey);
      setGrid(bf.view.grid);
      say('Доска открыта из файла — undo вернёт прежнюю');
    } catch {
      say('Не удалось прочитать файл доски');
    }
  };

  const exportPng = () => {
    const c = canvasRef.current; if (!c) return;
    const off = document.createElement('canvas');
    off.width = c.width; off.height = c.height;
    const ctx = off.getContext('2d'); if (!ctx) return;
    paint(ctx, c.clientWidth, c.clientHeight, window.devicePixelRatio || 1);
    const a = document.createElement('a');
    a.href = off.toDataURL('image/png');
    a.download = 'doska.png';
    a.click();
    say('PNG сохранён');
  };

  const invite = async () => {
    const host = window.location.hostname;
    const local = host === 'localhost' || host === '127.0.0.1' || host === '[::1]';
    if (local) {
      say('Ты на localhost: ученик сюда не попадёт. Открой доску по ссылке туннеля и копируй её');
      return;
    }
    const ok = await copyText(window.location.href);
    say(ok ? 'Ссылка-приглашение скопирована' : 'Скопируй адрес из строки браузера вручную');
  };

  const resetView = () => { setZoom(1); offsetRef.current = { x: 0, y: 0 }; redraw(); };

  return (
    <div className="shell">
      <input ref={fileRef} type="file" accept=".json,application/json" style={{ display: 'none' }} onChange={onPickFile} />
      <header className="top">
        <div className="brand"><span className="brand-dot" />Доска вдвоём</div>
        <div className="top-right">
          <div className="people">
            {people.slice(0, 4).map((p) => (
              <span key={p.sessionId} className={`avatar ${p.role}`} title={`${p.name} · ${p.role === 'tutor' ? 'репетитор' : 'ученик'}`}>
                {p.name.trim().charAt(0).toUpperCase()}
              </span>
            ))}
            {people.length === 0 && <span className="avatar ghost">·</span>}
          </div>
          <button className="ghost" onClick={invite} title="Скопировать ссылку для второго участника">🔗 Пригласить</button>
          <span className={connected ? 'badge ok' : 'badge bad'}><i className="dot" />{connected ? 'на связи' : 'нет связи'}</span>
          <span className="chip">{name} · {role === 'tutor' ? 'репетитор' : 'ученик'}</span>
          <span className="chip dim">{BUILD}</span>
          <button className="icon-btn" onClick={() => setHelp((v) => !v)} title="Горячие клавиши (?)">?</button>
        </div>
      </header>

      <div className="toolbar">
        <div className="group">
          <span className="glabel">Инструмент</span>
          <div className="tools">
            <button className="tool" disabled={!hist.canUndo}
                    onClick={() => clientRef.current?.publish({ destination: '/app/undo', body: '{}' })}
                    title="Отменить (Ctrl+Z)">
              <span className="tool-ico">↩</span><span className="tool-label">Отменить</span>
            </button>
            <button className="tool" disabled={!hist.canRedo}
                    onClick={() => clientRef.current?.publish({ destination: '/app/redo', body: '{}' })}
                    title="Вернуть (Ctrl+Shift+Z)">
              <span className="tool-ico">↪</span><span className="tool-label">Вернуть</span>
            </button>
            <button className={tool === 'hand' ? 'tool on' : 'tool'}
                    onClick={() => setTool('hand')} title="Рука (H)">
              <span className="tool-ico">✋</span><span className="tool-label">Рука</span>
            </button>

            {TOOLS.filter((t) =>
              t.id !== 'hand' && t.id !== 'line' && t.id !== 'dashLine' &&
              !FLAT.includes(t.id) && !STRAIGHT_SOLIDS.includes(t.id) && !OBLIQUE_SOLIDS.includes(t.id),
            ).map((t) => (
              <Fragment key={t.id}>
                <button className={tool === t.id ? 'tool on' : 'tool'}
                        onClick={() => setTool(t.id)} title={`${t.label} (${t.key})`}>
                  {SVG_ICONS.has(t.id) ? <SolidIcon kind={t.id} /> : <span className="tool-ico">{t.icon}</span>}
                  <span className="tool-label">{t.label}</span>
                </button>

                {t.id === 'eraser' && (
                  <>
                    {/* линия: сплошная / пунктирная */}
                    <div className="split" ref={lineRef}>
                      <button className={LINE_TOOLS.includes(tool) ? 'tool on' : 'tool'}
                              onClick={() => setTool(lineTool)}
                              title={`${TOOLS.find((x) => x.id === lineTool)!.label} (${TOOLS.find((x) => x.id === lineTool)!.key})`}>
                        <span className="tool-ico">{TOOLS.find((x) => x.id === lineTool)!.icon}</span>
                        <span className="tool-label">{TOOLS.find((x) => x.id === lineTool)!.label}</span>
                      </button>
                      <button className={lineMenu ? 'caret on' : 'caret'}
                              onClick={() => {
                                if (lineMenu) { setLineMenu(false); return; }
                                const r = lineRef.current!.getBoundingClientRect();
                                setLinePos({ top: r.bottom + 6, left: r.left });
                                setLineMenu(true);
                              }}
                              title="Выбрать тип линии">▾</button>
                      {lineMenu && linePos && (
                        <div className="menu" style={{ top: linePos.top, left: linePos.left }}>
                          {LINE_TOOLS.map((id) => {
                            const m = TOOLS.find((x) => x.id === id)!;
                            return (
                              <button key={id}
                                      className={lineTool === id ? 'menu-item on' : 'menu-item'}
                                      onClick={() => { setLineTool(id); setTool(id); setLineMenu(false); }}>
                                <span className="menu-ico">{m.icon}</span>{m.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* плоские фигуры */}
                    <div className="split" ref={splitRef}>
                      <button className={FLAT.includes(tool) ? 'tool on' : 'tool'}
                              onClick={() => setTool(flatTool)}
                              title={`${TOOLS.find((x) => x.id === flatTool)!.label} (${TOOLS.find((x) => x.id === flatTool)!.key})`}>
                        <span className="tool-ico">{TOOLS.find((x) => x.id === flatTool)!.icon}</span>
                        <span className="tool-label">{TOOLS.find((x) => x.id === flatTool)!.label}</span>
                      </button>
                      <button className={flatMenu ? 'caret on' : 'caret'}
                              onClick={() => {
                                if (flatMenu) { setFlatMenu(false); return; }
                                const r = splitRef.current!.getBoundingClientRect();
                                setMenuPos({ top: r.bottom + 6, left: r.left });
                                setFlatMenu(true);
                              }}
                              title="Выбрать плоскую фигуру">▾</button>
                      {flatMenu && menuPos && (
                        <div className="menu" style={{ top: menuPos.top, left: menuPos.left }}>
                          {FLAT.map((id) => {
                            const m = TOOLS.find((x) => x.id === id)!;
                            return (
                              <button key={id}
                                      className={flatTool === id ? 'menu-item on' : 'menu-item'}
                                      onClick={() => { setFlatTool(id); setTool(id); setFlatMenu(false); }}>
                                <span className="menu-ico">{m.icon}</span>{m.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* прямые тела */}
                    <div className="split" ref={solidRef}>
                      <button className={STRAIGHT_SOLIDS.includes(tool) ? 'tool on' : 'tool'}
                              onClick={() => setTool(solidTool)}
                              title={`${TOOLS.find((x) => x.id === solidTool)!.label} (${TOOLS.find((x) => x.id === solidTool)!.key})`}>
                        <SolidIcon kind={solidTool} />
                        <span className="tool-label">{TOOLS.find((x) => x.id === solidTool)!.label}</span>
                      </button>
                      <button className={solidMenu ? 'caret on' : 'caret'}
                              onClick={() => {
                                if (solidMenu) { setSolidMenu(false); return; }
                                const r = solidRef.current!.getBoundingClientRect();
                                setSolidPos({ top: r.bottom + 6, left: r.left });
                                setSolidMenu(true);
                              }}
                              title="Выбрать прямое тело">▾</button>
                      {solidMenu && solidPos && (
                        <div className="menu" style={{ top: solidPos.top, left: solidPos.left }}>
                          {STRAIGHT_SOLIDS.map((id) => {
                            const m = TOOLS.find((x) => x.id === id)!;
                            return (
                              <button key={id}
                                      className={solidTool === id ? 'menu-item on' : 'menu-item'}
                                      onClick={() => { setSolidTool(id); setTool(id); setSolidMenu(false); }}>
                                <span className="menu-ico"><SolidIcon kind={id} /></span>{m.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* наклонные тела */}
                    <div className="split" ref={obliqueRef}>
                      <button className={OBLIQUE_SOLIDS.includes(tool) ? 'tool on' : 'tool'}
                              onClick={() => setTool(obliqueTool)}
                              title={`${TOOLS.find((x) => x.id === obliqueTool)!.label} (${TOOLS.find((x) => x.id === obliqueTool)!.key})`}>
                        <SolidIcon kind={obliqueTool} />
                        <span className="tool-label">{TOOLS.find((x) => x.id === obliqueTool)!.label}</span>
                      </button>
                      <button className={obliqueMenu ? 'caret on' : 'caret'}
                              onClick={() => {
                                if (obliqueMenu) { setObliqueMenu(false); return; }
                                const r = obliqueRef.current!.getBoundingClientRect();
                                setObliquePos({ top: r.bottom + 6, left: r.left });
                                setObliqueMenu(true);
                              }}
                              title="Выбрать наклонное тело">▾</button>
                      {obliqueMenu && obliquePos && (
                        <div className="menu" style={{ top: obliquePos.top, left: obliquePos.left }}>
                          {OBLIQUE_SOLIDS.map((id) => {
                            const m = TOOLS.find((x) => x.id === id)!;
                            return (
                              <button key={id}
                                      className={obliqueTool === id ? 'menu-item on' : 'menu-item'}
                                      onClick={() => { setObliqueTool(id); setTool(id); setObliqueMenu(false); }}>
                                <span className="menu-ico"><SolidIcon kind={id} /></span>{m.label}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  </>
                )}
              </Fragment>
            ))}
          </div>
        </div>

        <div className="group">
          <span className="glabel">Подпись точки</span>
          <input
            className="label-input"
            value={labelText}
            onChange={(e) => setLabelText(e.target.value)}
            placeholder="авто: A, B, C…"
            maxLength={4}
          />
        </div>

        <div className="group">
          <span className="glabel">Масштаб · {Math.round(zoom * 100)}%</span>
          <div className="row">
            <button className="icon-btn" onClick={() => setZoom((z) => clampZoom(z - 0.2))} title="Отдалить (−)">−</button>
            <input type="range" min={40} max={300} value={zoom * 100} onChange={(e) => setZoom(clampZoom(+e.target.value / 100))} />
            <button className="icon-btn" onClick={() => setZoom((z) => clampZoom(z + 0.2))} title="Приблизить (+)">+</button>
            <button className="icon-btn" onClick={resetView} title="Сбросить вид (0)">⟲</button>
          </div>
        </div>

        <div className="group">
          <span className="glabel">Цвет</span>
          <div className="swatches">
            {SWATCHES.map((s) => (
              <button key={s} className={color === s ? 'swatch on' : 'swatch'}
                      style={{ background: s }} onClick={() => setColor(s)} title={s} />
            ))}
            <input type="color" className="swatch pick" value={color}
                  onChange={(e) => setColor(e.target.value)} title="Свой цвет" />
          </div>
        </div>

        <div className="group">
          <span className="glabel">Толщина · {width}px</span>
          <input type="range" min={1} max={24} value={width} onChange={(e) => setWidth(+e.target.value)} />
        </div>

        <div className="group">
          <span className="glabel">Прозрачность · {Math.round(opacity * 100)}%</span>
          <input type="range" min={10} max={100} value={opacity * 100} onChange={(e) => setOpacity(+e.target.value / 100)} />
        </div>

        <div className="group">
          <span className="glabel">Холст</span>
          <div className="row">
            <button className={grid ? 'toggle on' : 'toggle'} onClick={() => setGrid(!grid)} title="Сетка (G)">▦ Сетка</button>
            <select className="select" value={theme} onChange={(e) => setTheme(e.target.value as ThemeKey)}>
              <option value="slate">Грифельная</option>
              <option value="paper">Бумага</option>
              <option value="blueprint">Синька</option>
              <option value="plain">Чистый лист</option>
            </select>
          </div>
        </div>

        <div className="group actions">
          <button className="ghost" onClick={saveBoard} title="Сохранить доску в файл на компьютер">💾 Сохранить</button>
          <button className="ghost" onClick={() => fileRef.current?.click()} title="Открыть доску из файла и продолжить">📂 Открыть</button>
          <button className="ghost" onClick={exportPng} title="Сохранить как PNG">⬇ PNG</button>
          <button className={armClear ? 'danger arm' : 'danger'} onClick={doClear}>
            {armClear ? 'Точно стереть?' : '🗑 Очистить'}
          </button>
        </div>
      </div>

      <div className="canvas-wrap" ref={wrapRef}>
        <canvas
          ref={canvasRef}
          style={{ cursor: tool === 'eraser' ? 'none' : tool === 'hand' ? 'grab' : 'crosshair' }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onPointerLeave={() => { up(); hideCursor(); }}
        />
        <div ref={eraserCursorRef} className="eraser-cursor" />
        <div className="hint">рисуй мышью или пером · 💾 сохранить доску в файл · 📂 открыть и продолжить · коллега видит всё то же</div>
        {help && (
          <div className="help">
            <div className="help-head"><b>Горячие клавиши</b>
              <button className="icon-btn" onClick={() => setHelp(false)}>×</button></div>
            <ul>
              <li><kbd>P</kbd> мел · <kbd>M</kbd> маркер · <kbd>E</kbd> ластик</li>
              <li><kbd>L</kbd> линия · <kbd>R</kbd> прямоугольник · <kbd>O</kbd> эллипс · <kbd>H</kbd> рука</li>
              <li><kbd>Ctrl+Z</kbd> undo · <kbd>Ctrl+Shift+Z</kbd> redo</li>
              <li><kbd>[</kbd> / <kbd>]</kbd> толщина · <kbd>+</kbd> / <kbd>−</kbd> масштаб · <kbd>0</kbd> сброс вида</li>
              <li><kbd>G</kbd> сетка · <kbd>?</kbd> эта панель</li>
              <li><kbd>N</kbd> точка с подписью · текст из поля «Подпись» или авто A, B, C…</li>
            </ul>
          </div>
        )}
        {toast && <div className="toast">{toast}</div>}
      </div>
    </div>
  );
}