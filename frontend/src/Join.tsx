import { useState } from 'react';
import type { Role } from './types';

export default function Join({ onJoin }: { onJoin: (name: string, role: Role) => void }) {
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('tutor');

  return (
    <div className="join">
      <section className="join-hero">
        <div className="hero-chalk">
          <svg viewBox="0 0 420 220" className="hero-svg" aria-hidden="true">
            <path className="chalk-line" d="M20 170 C 90 40, 150 210, 210 90 S 330 30, 400 120" />
            <path className="chalk-line thin" d="M30 190 L 390 190" />
            <circle className="chalk-dot" cx="210" cy="90" r="6" />
          </svg>
          <span className="float f1">∑</span>
          <span className="float f2">√x</span>
          <span className="float f3">π</span>
          <span className="float f4">∫</span>
        </div>
        <h1 className="hero-title">Доска вдвоём</h1>
        <p className="hero-sub">
          Один холст на двоих: репетитор объясняет, ученик решает — и оба видят каждый штрих
          в реальном времени. Мел, маркер, ластик, фигуры и общая история отмен.
        </p>
        <ul className="hero-points">
          <li><b>Живой холст.</b> Линии появляются у обоих мгновенно, без перезагрузок.</li>
          <li><b>Общая история.</b> Undo и redo работают поверх доски для всех участников.</li>
          <li><b>Приглашение ссылкой.</b> Второй участник открывает тот же адрес и входит.</li>
        </ul>
      </section>

      <form
        className="join-card"
        onSubmit={(e) => { e.preventDefault(); if (name.trim()) onJoin(name.trim(), role); }}
      >
        <span className="card-kicker">вход на доску</span>
        <label className="field-label" htmlFor="name">Как тебя зовут</label>
        <input id="name" className="text-input" value={name} autoFocus
               onChange={(e) => setName(e.target.value)} placeholder="Например, Анна" />

        <label className="field-label">Кто ты сегодня</label>
        <div className="role-cards">
          <button type="button" className={role === 'tutor' ? 'role-card on tutor' : 'role-card tutor'}
                  onClick={() => setRole('tutor')}>
            <span className="role-ico">🎓</span>
            <span className="role-name">Репетитор</span>
            <span className="role-desc">веду урок и объясняю</span>
          </button>
          <button type="button" className={role === 'student' ? 'role-card on student' : 'role-card student'}
                  onClick={() => setRole('student')}>
            <span className="role-ico">✏️</span>
            <span className="role-name">Ученик</span>
            <span className="role-desc">решаю и пробую сам</span>
          </button>
        </div>

        <button className="primary" type="submit" disabled={!name.trim()}>Войти на доску →</button>
        <p className="join-hint">Открой второе окно (инкогнито) и войди второй ролью — увидите одну доску.</p>
      </form>
    </div>
  );
}