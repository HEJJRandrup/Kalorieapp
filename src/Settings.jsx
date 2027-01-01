import { useEffect, useMemo, useState } from 'react';
import { api } from './api.js';
import { TopBar } from './components.jsx';
import { dateLabel, grams, toDateKey } from './format.js';
import { calculateDailyGoal } from '../shared/calorieGoal.js';
import { MAX_GOAL, MIN_GOAL, parseDecimal } from '../shared/nutrition.js';

function WeightChart({ entries }) {
  if (entries.length < 2) return null;
  const chronological = [...entries].reverse();
  const values = chronological.map((entry) => entry.weightKg);
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(0.4, max - min);
  const width = 320;
  const height = 92;
  const pad = 8;
  const points = chronological.map((entry, index) => {
    const x = pad + (index * (width - pad * 2)) / (chronological.length - 1);
    const y = height - pad - ((entry.weightKg - min) / span) * (height - pad * 2);
    return `${x},${y}`;
  });
  return (
    <svg className="weight-chart" viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Vægtudvikling">
      <polyline fill="none" stroke="#1f6f54" strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={points.join(' ')} />
    </svg>
  );
}

export default function Settings({ profile, onSaved, onUpdated, onDeleted, onCancel }) {
  const [name, setName] = useState(profile.name);
  const [goal, setGoal] = useState(String(profile.dailyCalorieGoal));
  const [sex, setSex] = useState(profile.sex ?? '');
  const [heightCm, setHeightCm] = useState(profile.heightCm == null ? '' : String(profile.heightCm));
  const [weightKg, setWeightKg] = useState(profile.latestWeightKg == null ? '' : String(profile.latestWeightKg).replace('.', ','));
  const [ageYears, setAgeYears] = useState(profile.ageYears == null ? '' : String(profile.ageYears));
  const [weeklyLossKg, setWeeklyLossKg] = useState(
    profile.weeklyLossKg == null ? '0,5' : String(profile.weeklyLossKg).replace('.', ','),
  );
  const [calculated, setCalculated] = useState(null);
  const [weights, setWeights] = useState(null);
  const [weightDate, setWeightDate] = useState(() => toDateKey());
  const [weightValue, setWeightValue] = useState(
    profile.latestWeightKg == null ? '' : String(profile.latestWeightKg).replace('.', ','),
  );
  const [error, setError] = useState('');
  const [calcError, setCalcError] = useState('');
  const [weightError, setWeightError] = useState('');
  const [saving, setSaving] = useState(false);
  const [savingWeight, setSavingWeight] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    let active = true;
    api.weights(profile.id).then(
      (list) => active && setWeights(list),
      (err) => active && setWeightError(err.message),
    );
    return () => {
      active = false;
    };
  }, [profile.id]);

  const latestWeight = weights?.[0]?.weightKg ?? profile.latestWeightKg;

  useEffect(() => {
    if (latestWeight != null && weightKg === '') {
      setWeightKg(String(latestWeight).replace('.', ','));
    }
  }, [latestWeight, weightKg]);

  function nudge(delta) {
    const current = parseDecimal(goal);
    const base = Number.isFinite(current) ? current : profile.dailyCalorieGoal;
    setGoal(String(Math.min(MAX_GOAL, Math.max(MIN_GOAL, base + delta))));
  }

  const preview = useMemo(() => calculated, [calculated]);

  function readCalculator() {
    if (sex !== 'male' && sex !== 'female') return { error: 'Vælg køn, fordi formlen afhænger af det.' };
    const height = parseDecimal(heightCm);
    const weight = parseDecimal(weightKg);
    const age = parseDecimal(ageYears);
    const loss = parseDecimal(weeklyLossKg);
    if (!(height >= 80 && height <= 250)) return { error: 'Højden skal være mellem 80 og 250 cm.' };
    if (!(weight >= 20 && weight <= 400)) return { error: 'Vægten skal være mellem 20 og 400 kg.' };
    if (!(age >= 10 && age <= 120)) return { error: 'Alderen skal være mellem 10 og 120 år.' };
    if (!(loss >= 0 && loss <= 2)) return { error: 'Vægttabet skal være mellem 0 og 2 kg pr. uge.' };
    return {
      input: {
        sex,
        heightCm: Math.round(height),
        weightKg: Math.round(weight * 10) / 10,
        ageYears: Math.round(age),
        weeklyLossKg: Math.round(loss * 10) / 10,
      },
    };
  }

  async function persistCalculator(extra = {}) {
    const parsed = readCalculator();
    if (parsed.error) {
      setCalcError(parsed.error);
      return null;
    }
    const result = calculateDailyGoal(parsed.input);
    setCalculated(result);
    setCalcError('');
    const updated = await api.updateProfile(profile.id, {
      sex: parsed.input.sex,
      heightCm: parsed.input.heightCm,
      ageYears: parsed.input.ageYears,
      weeklyLossKg: parsed.input.weeklyLossKg,
      ...extra,
    });
    onUpdated?.(updated);
    return { result, updated };
  }

  async function calculate(event) {
    event.preventDefault();
    try {
      await persistCalculator();
    } catch (err) {
      setCalcError(err.message);
    }
  }

  async function useCalculatedGoal() {
    try {
      const saved = await persistCalculator();
      if (!saved) return;
      setGoal(String(saved.result.goal));
      const updated = await api.updateProfile(profile.id, { dailyCalorieGoal: saved.result.goal });
      onUpdated?.(updated);
    } catch (err) {
      setCalcError(err.message);
    }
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
      const payload = { name: name.trim(), dailyCalorieGoal: Math.round(value) };
      if (sex === 'male' || sex === 'female') payload.sex = sex;
      onSaved(await api.updateProfile(profile.id, payload));
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  async function saveWeight(event) {
    event.preventDefault();
    const value = parseDecimal(weightValue);
    if (!(value >= 20 && value <= 400)) {
      return setWeightError('Vægten skal være mellem 20 og 400 kg.');
    }
    setSavingWeight(true);
    setWeightError('');
    try {
      await api.saveWeight(profile.id, { date: weightDate, weightKg: Math.round(value * 10) / 10 });
      const [list, updated] = await Promise.all([api.weights(profile.id), api.profile(profile.id)]);
      setWeights(list);
      setWeightKg(String(list[0]?.weightKg ?? value).replace('.', ','));
      onUpdated?.(updated);
    } catch (err) {
      setWeightError(err.message);
    } finally {
      setSavingWeight(false);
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
          <p className="muted small-text">Du kan stadig sætte målet manuelt.</p>
        </div>
        <fieldset className="field sex-field">
          <legend>Køn</legend>
          <div className="choice-row" role="group" aria-label="Køn">
            <button type="button" className="choice-btn" aria-pressed={sex === 'male'} onClick={() => setSex('male')}>Mand</button>
            <button type="button" className="choice-btn" aria-pressed={sex === 'female'} onClick={() => setSex('female')}>Kvinde</button>
          </div>
        </fieldset>
        <label className="field">
          <span>Navn</span>
          <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} autoComplete="off" />
        </label>
        {error && <p className="notice error" role="alert">{error}</p>}
        <button type="submit" className="btn primary block-btn" disabled={saving}>Gem</button>
      </form>

      <form className="card stack" onSubmit={calculate} noValidate>
        <h2>Beregn dagsmål</h2>
        <p className="muted small-text">
          Mifflin-St Jeor med let aktivitet. Der trækkes 1100 kcal fra for hvert kg, du vil tabe pr. uge.
        </p>
        <div className="grid-2">
          <label className="field">
            <span>Højde (cm)</span>
            <input value={heightCm} onChange={(e) => setHeightCm(e.target.value)} inputMode="numeric" />
          </label>
          <label className="field">
            <span>Vægt (kg)</span>
            <input value={weightKg} onChange={(e) => setWeightKg(e.target.value)} inputMode="decimal" />
          </label>
          <label className="field">
            <span>Alder</span>
            <input value={ageYears} onChange={(e) => setAgeYears(e.target.value)} inputMode="numeric" />
          </label>
          <label className="field">
            <span>Kg pr. uge</span>
            <input value={weeklyLossKg} onChange={(e) => setWeeklyLossKg(e.target.value)} inputMode="decimal" />
          </label>
        </div>
        {latestWeight != null && (
          <p className="muted small-text">Seneste gemte vægt: {grams(latestWeight)} kg</p>
        )}
        {calcError && <p className="notice error" role="alert">{calcError}</p>}
        {preview && (
          <div className="notice ok" role="status">
            <strong>Beregnet dagsmål: {preview.goal} kcal</strong>
            {preview.floored && (
              <p className="small-text">Målet er sat til 1200 kcal, fordi det beregnede tal ellers ville være lavere.</p>
            )}
          </div>
        )}
        <button type="submit" className="btn block-btn">Beregn</button>
        {preview && (
          <button type="button" className="btn primary block-btn" onClick={useCalculatedGoal}>
            Brug som dagsmål
          </button>
        )}
      </form>

      <section className="card stack">
        <h2>Vægt</h2>
        <form className="stack" onSubmit={saveWeight} noValidate>
          <div className="grid-2">
            <label className="field">
              <span>Dato</span>
              <input type="date" value={weightDate} max={toDateKey()} onChange={(e) => setWeightDate(e.target.value)} />
            </label>
            <label className="field">
              <span>Vægt (kg)</span>
              <input value={weightValue} onChange={(e) => setWeightValue(e.target.value)} inputMode="decimal" />
            </label>
          </div>
          {weightError && <p className="notice error" role="alert">{weightError}</p>}
          <button type="submit" className="btn primary block-btn" disabled={savingWeight}>
            {savingWeight ? 'Gemmer…' : 'Gem vægt'}
          </button>
        </form>
        {weights && <WeightChart entries={weights} />}
        {weights?.length === 0 && <p className="empty">Ingen vægt gemt endnu.</p>}
        {weights && weights.length > 0 && (
          <ul className="weight-list">
            {weights.map((entry) => (
              <li key={entry.id}>
                <span>{dateLabel(entry.date)}</span>
                <strong>{grams(entry.weightKg)} kg</strong>
              </li>
            ))}
          </ul>
        )}
      </section>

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
