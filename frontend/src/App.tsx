import { useState } from 'react';
import Join from './Join';
import Board from './Board';
import type { Role } from './types';

export default function App() {
  const [session, setSession] = useState<{ name: string; role: Role } | null>(null);
  return session
    ? <Board name={session.name} role={session.role} />
    : <Join onJoin={(name, role) => setSession({ name, role })} />;
}