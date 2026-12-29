import { useState } from 'react';
import { api } from './api.js';
import { TopBar } from './components.jsx';
import { MAX_GOAL, MIN_GOAL, parseDecimal } from '../shared/nutrition.js';

export default function Settings({ profile, onSaved, onDeleted, onCancel }) {
  const [name, setName] = useState(profile.name);
  const [goal, setGoal] = useState(String(profile.dailyCalorieGoal));
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  function nudge(delta) {
    const current = parseDecimal(goal);
    const base = Number.isFinite(current) ? current : profile.dailyCalorieGoal;
    setGoal(String(Math.min(MAX_GOAL, Math.max(MIN_GOAL, base + delta))));
  }

  async function submit(event) {
    event.preventDefault();
    const value = parseDecimal(goal);
    if (!name.trim()) return setError('Skriv et navn.');
    if (!(value >= MIN_GOAL && value <= MAX_GOAL)) {
      return setError(`Dagsmålet skal være mellem ${MIN_GOAL} og ${MAX_GOAL} kcal.`);
    }
    setSaving(true);
    setError('');
    try {
      onSaved(await api.updateProfile(profile.id, { name: name.trim(), dailyCalorieGoal: Math.round(value) }));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function remove() {
    try {
      await api.deleteProfile(profile.id);
      onDeleted();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <main className="screen">
      <TopBar title="Mål og profil" onBack={onCancel} />
      <form className="card stack" onSubmit={submit} noValidate>
        <div className="field">
          <label htmlFor="goal">Dagligt kaloriemål (kcal)</label>
          <div className="stepper">
            <button type="button" className="icon-btn" onClick={() => nudge(-50)} aria-label="Sænk med 50 kcal">−</button>
            <input id="goal" value={goal} onChange={(e) => setGoal(e.target.value)} inputMode="numeric" />
            <button type="button" className="icon-btn" onClick={() => nudge(50)} aria-label="Hæv med 50 kcal">+</button>
          </div>
        </div>
        <label className="field">
          <span>Navn</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
        </label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button type="submit" className="btn primary block-btn" disabled={saving}>Gem</button>
      </form>

      <section className="card stack">
        <h2>Slet profil</h2>
        <p className="muted">Profilen og alle dens måltider bliver slettet permanent.</p>
        {confirmDelete ? (
          <div className="row">
            <button className="btn grow" onClick={() => setConfirmDelete(false)}>Annuller</button>
            <button className="btn danger grow" onClick={remove}>Ja, slet profil</button>
          </div>
        ) : (
          <button className="btn danger-outline block-btn" onClick={() => setConfirmDelete(true)}>Slet profil</button>
        )}
      </section>
    </main>
  );
}
