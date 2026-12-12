export type Role = 'student' | 'tutor';

export type Tool =
  | 'pen' | 'marker' | 'eraser' | 'line' | 'dashLine' | 'rect' | 'ellipse' | 'hand'
  | 'triangle' | 'parallelogram'
  | 'box' | 'cylinder' | 'cone' | 'pyramid' | 'sphere'
  | 'triPyramid' | 'hexPyramid'
  | 'obliqueCone' | 'obliqueBox' | 'obliqueCylinder' | 'obliquePyramid'
  | 'label';

export interface Point { x: number; y: number }

export interface Stroke {
  id: string; role: Role; color: string; width: number; tool: Tool; points: Point[];
  text?: string;
}

export interface DrawMsg {
  strokeId: string; role: Role; color: string; width: number; tool: Tool; points: Point[];
  text?: string;
}

export interface Participant { 
  sessionId: string; name: string; role: Role 
}

export interface History { 
  canUndo: boolean; canRedo: boolean 
}

export interface ServerMsg {
  type: 'stroke' | 'snapshot' | 'presence' | 'history';
  payload: any;
}

export const isShape = (t: Tool) =>
  ['line', 'dashLine', 'rect', 'ellipse', 'triangle', 'parallelogram',
   'box', 'cylinder', 'cone', 'pyramid', 'sphere',
   'triPyramid', 'hexPyramid',
   'obliqueCone', 'obliqueBox', 'obliqueCylinder', 'obliquePyramid'].includes(t);