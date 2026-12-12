import type { Stroke, Tool } from './types';

export interface BoardView { theme: string; grid: boolean }
export interface BoardFile {
  format: string; version: number; savedAt: string; view: BoardView; strokes: Stroke[];
}

export type SaveResult = 'picked' | 'downloaded' | 'cancelled';

const TOOLS: string[] = [
  'pen', 'marker', 'eraser', 'line', 'dashLine', 'rect', 'ellipse', 'hand',
  'triangle', 'parallelogram',
  'box', 'cylinder', 'cone', 'pyramid', 'sphere',
  'triPyramid', 'hexPyramid',
  'obliqueCone', 'obliqueBox', 'obliqueCylinder', 'obliquePyramid',
  'label',
];

function buildFile(strokes: Stroke[], view: BoardView): BoardFile {
  return {
    format: 'whiteboard-board',
    version: 1,
    savedAt: new Date().toISOString(),
    view,
    strokes,
  };
}

function suggestedName(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `doska-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}.json`;
}

export async function saveBoardToFile(strokes: Stroke[], view: BoardView): Promise<SaveResult> {
  const json = JSON.stringify(buildFile(strokes, view), null, 2);
  const name = suggestedName();
  const w = window as any;

  // Родной диалог «Сохранить как…» с выбором папки (Chromium + secure context).
  if (typeof w.showSaveFilePicker === 'function' && window.isSecureContext) {
    try {
      const handle = await w.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: 'Доска (JSON)', accept: { 'application/json': ['.json'] } }],
      });
      const writable = await handle.createWritable();
      await writable.write(json);
      await writable.close();
      return 'picked';
    } catch (err: any) {
      if (err && err.name === 'AbortError') return 'cancelled'; // пользователь закрыл диалог
      // иная ошибка — падаем в запасной путь ниже
    }
  }

  // Запасной путь: обычное скачивание в папку загрузок браузера.
  const blob = new Blob([json], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  URL.revokeObjectURL(a.href);
  return 'downloaded';
}

//хелпер для обрезки лишних пробелов
const normalize = (v: any): any => {
  if (Array.isArray(v)) return v.map(normalize);
  if (v && typeof v === 'object') {
    const out: Record<string, any> = {};
    for (const [k, val] of Object.entries(v)) out[k.trim()] = normalize(val);
    return out;
  }
  return typeof v === 'string' ? v.trim() : v;
};

export async function readBoardFile(file: File): Promise<BoardFile> {
  const data = normalize(JSON.parse(await file.text()));
  if (!data || data.format !== 'whiteboard-board' || !Array.isArray(data.strokes)) {
    throw new Error('bad format');
  }
  const strokes: Stroke[] = [];
  const seen = new Set<string>();
  for (const s of data.strokes) {
    if (!s || typeof s.id !== 'string' || seen.has(s.id) || !Array.isArray(s.points)) continue;
    const points = s.points
      .filter((p: any) => p && typeof p.x === 'number' && typeof p.y === 'number' && isFinite(p.x) && isFinite(p.y))
      .map((p: any) => ({ x: p.x, y: p.y }));
    if (!points.length) continue;
    strokes.push({
      id: s.id,
      role: s.role === 'student' ? 'student' : 'tutor',
      color: typeof s.color === 'string' ? s.color : '#f2f7f4',
      width: typeof s.width === 'number' && isFinite(s.width) ? Math.min(64, Math.max(1, s.width)) : 4,
      tool: TOOLS.includes(s.tool) ? (s.tool as Tool) : 'pen',
      text: typeof s.text === 'string' ? s.text : undefined,
      points,
    });
    seen.add(s.id);
  }
  return {
    format: 'whiteboard-board',
    version: 1,
    savedAt: typeof data.savedAt === 'string' ? data.savedAt : '',
    view: {
      theme: typeof data.view?.theme === 'string' ? data.view.theme : 'slate',
      grid: data.view?.grid !== false,
    },
    strokes,
  };
}