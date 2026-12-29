import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { navigate } from './router.js';
import { dateLabel, kcal, shiftDate, timeLabel, toDateKey } from './format.js';
import { Avatar } from './ProfilePicker.jsx';
import { Macros, macroLine } from './components.jsx';
import { sumNutrition } from '../shared/nutrition.js';

export default function DayOverview({ profile, date, onDateChange }) {
  const [meals, setMeals] = useState(null);
  const [error, setError] = useState('');
  const [confirmId, setConfirmId] = useState(null);

  const load = useCallback(async () => {
    setError('');
    try {
      setMeals(await api.meals(profile.id, date));
    } catch (err) {
      setError(err.message);
    }
  }, [profile.id, date]);

  useEffect(() => {
    let active = true;
    setMeals(null);
    setError('');
    api.meals(profile.id, date).then(
      (list) => active && setMeals(list),
      (err) => active && setError(err.message),
    );
    return () => {
      active = false;
    };
  }, [profile.id, date]);

  async function remove(mealId) {
    try {
      await api.deleteMeal(profile.id, mealId);
      setConfirmId(null);
      setMeals((list) => list.filter((m) => m.id !== mealId));
    } catch (err) {
      setError(err.message);
    }
  }

  const totals = sumNutrition((meals ?? []).flatMap((m) => m.items));
  const goal = profile.dailyCalorieGoal;
  const eaten = Math.round(totals.kcal);
  const remaining = goal - eaten;
  const percent = Math.min(100, (eaten / goal) * 100);
  const over = remaining < 0;
  const isToday = date === toDateKey();

  return (
    <main className="screen with-footer">
      <header className="topbar">
        <button className="profile-switch" onClick={() => navigate('/')} aria-label={`${profile.name}. Skift profil`}>
          <Avatar profile={profile} small />
          <span>
            <strong className="block">{profile.name}</strong>
            <span className="muted small-text">Skift profil</span>
          </span>
        </button>
        <span className="grow" />
        <button className="btn compact" onClick={() => navigate(`/profil/${profile.id}/indstillinger`)}>
          Dagsmål
        </button>
      </header>

      <nav className="date-nav" aria-label="Vælg dag">
        <button className="icon-btn" onClick={() => onDateChange(shiftDate(date, -1))} aria-label="Forrige dag">‹</button>
        <button className="date-label" onClick={() => onDateChange(toDateKey())} disabled={isToday}>
          {dateLabel(date)}
        </button>
        <button className="icon-btn" onClick={() => onDateChange(shiftDate(date, 1))} aria-label="Næste dag" disabled={isToday}>›</button>
      </nav>

      <section className="card summary" aria-label="Dagsoverblik">
        <div className="summary-head">
          <div>
            <span className="big-number" data-testid="eaten">{kcal(eaten)}</span>
            <span className="muted"> / {kcal(goal)} kcal</span>
          </div>
          <span className={`pill${over ? ' over' : ''}`}>
            {over ? `${kcal(-remaining)} kcal over` : `${kcal(remaining)} kcal tilbage`}
          </span>
        </div>
        <div
          className={`bar${over ? ' over' : ''}`}
          role="progressbar"
          aria-label="Kalorier i forhold til dagsmål"
          aria-valuemin={0}
          aria-valuemax={goal}
          aria-valuenow={Math.min(eaten, goal)}
          aria-valuetext={`${eaten} af ${goal} kcal`}
        >
          <div className="bar-fill" style={{ width: `${percent}%` }} />
        </div>
        <Macros totals={totals} />
      </section>

      <section aria-labelledby="history-title">
        <h2 id="history-title" className="section-title">Dagens måltider</h2>
        {error && (
          <div className="notice error" role="alert">
            {error} <button className="link-btn" onClick={load}>Prøv igen</button>
          </div>
        )}
        {!meals && !error && <p className="muted">Indlæser…</p>}
        {meals?.length === 0 && <p className="empty">Ingen måltider registreret endnu.</p>}
        <ul className="meal-list">
          {meals?.map((meal) => (
            <li key={meal.id} className="card meal">
              <button className="meal-main" onClick={() => navigate(`/profil/${profile.id}/maaltid/${meal.id}`)}>
                <span className="grow">
                  <strong className="block">{meal.name}</strong>
                  <span className="muted small-text block">
                    {timeLabel(meal.createdAt)} · {meal.items.map((i) => i.name).join(', ')}
                  </span>
                  <span className="muted small-text block">{macroLine(meal.totals)}</span>
                </span>
                <strong className="nowrap">{kcal(meal.totals.kcal)} kcal</strong>
              </button>
              <div className="meal-actions">
                {confirmId === meal.id ? (
                  <>
                    <button className="btn compact grow" onClick={() => setConfirmId(null)}>Behold</button>
                    <button className="btn compact danger grow" onClick={() => remove(meal.id)}>Ja, slet</button>
                  </>
                ) : (
                  <>
                    <button className="btn compact ghost grow" onClick={() => navigate(`/profil/${profile.id}/maaltid/${meal.id}`)}>
                      Rediger
                    </button>
                    <button className="btn compact ghost grow" onClick={() => setConfirmId(meal.id)}>Slet</button>
                  </>
                )}
              </div>
            </li>
          ))}
        </ul>
      </section>

      <div className="footer">
        <button className="btn primary block-btn large" onClick={() => navigate(`/profil/${profile.id}/nyt`)}>
          + Tilføj måltid
        </button>
      </div>
    </main>
  );
}
