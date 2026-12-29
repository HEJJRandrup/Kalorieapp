import { useEffect, useState } from 'react';
import { api } from './api.js';
import { kcal } from './format.js';
import { MAX_GOAL, MIN_GOAL, parseDecimal } from '../shared/nutrition.js';

export const avatarColor = (id) => `hsl(${(id * 67 + 90) % 360} 45% 38%)`;

export function Avatar({ profile, small }) {
  return (
    <span className={`avatar${small ? ' small' : ''}`} style={{ background: avatarColor(profile.id) }} aria-hidden="true">
      {profile.name.trim().charAt(0).toLocaleUpperCase('da')}
    </span>
  );
}

function useInstallPrompt() {
  const [prompt, setPrompt] = useState(null);
  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setPrompt(event);
    };
    const onInstalled = () => setPrompt(null);
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  return prompt
    ? async () => {
        await prompt.prompt();
        setPrompt(null);
      }
    : null;
}

export default function ProfilePicker({ profiles, onSelect, onCreated }) {
  const [adding, setAdding] = useState(false);
  const [name, setName] = useState('');
  const [goal, setGoal] = useState('2000');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const install = useInstallPrompt();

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
      const profile = await api.createProfile({ name: name.trim(), dailyCalorieGoal: Math.round(value) });
      onCreated(profile);
      onSelect(profile);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  return (
    <main className="screen">
      <header className="hero">
        <img src="/icons/icon.svg" alt="" width="56" height="56" />
        <h1>Kalorieapp</h1>
        <p className="muted">Hvem bruger appen?</p>
      </header>

      {profiles.length === 0 && <p className="empty">Der er ingen profiler endnu. Opret den første.</p>}

      <ul className="profile-list">
        {profiles.map((profile) => (
          <li key={profile.id}>
            <button className="profile-card" onClick={() => onSelect(profile)}>
              <Avatar profile={profile} />
              <span className="grow">
                <strong>{profile.name}</strong>
                <span className="muted block">Dagsmål {kcal(profile.dailyCalorieGoal)} kcal</span>
              </span>
              <span className="chevron" aria-hidden="true">›</span>
            </button>
          </li>
        ))}
      </ul>

      {adding ? (
        <form className="card stack" onSubmit={submit} noValidate>
          <h2>Ny profil</h2>
          <label className="field">
            <span>Navn</span>
            <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoFocus autoComplete="off" />
          </label>
          <label className="field">
            <span>Dagligt kaloriemål (kcal)</span>
            <input value={goal} onChange={(e) => setGoal(e.target.value)} inputMode="numeric" />
          </label>
          {error && <p className="notice error" role="alert">{error}</p>}
          <div className="row">
            <button type="button" className="btn grow" onClick={() => setAdding(false)}>Annuller</button>
            <button type="submit" className="btn primary grow" disabled={saving}>Opret profil</button>
          </div>
        </form>
      ) : (
        <button className="btn dashed block-btn" onClick={() => setAdding(true)}>+ Tilføj profil</button>
      )}

      {install && (
        <button className="btn block-btn" onClick={install}>Installer appen på telefonen</button>
      )}
    </main>
  );
}
