import { useEffect, useState } from 'react';
import { FOODS, SEARCH_FOOD_LIMIT, matchingFoods, searchFoods } from '../shared/foods.js';
import { NUTRIENT_LIMITS, parseDecimal } from '../shared/nutrition.js';
import { api } from './api.js';
import { kcal } from './format.js';

const FIELDS = [
  ['kcalPer100g', 'Kalorier (kcal)', NUTRIENT_LIMITS.kcal],
  ['proteinPer100g', 'Protein (g)', NUTRIENT_LIMITS.protein],
  ['carbsPer100g', 'Kulhydrat (g)', NUTRIENT_LIMITS.carbs],
  ['fatPer100g', 'Fedt (g)', NUTRIENT_LIMITS.fat],
];

function asFood(ingredient) {
  return {
    ...ingredient,
    defaultGrams: 100,
    custom: true,
  };
}

function foodKey(food) {
  return food.custom ? `custom-${food.id}` : food.name;
}

export default function IngredientPicker({ onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState(null);
  const [customFoods, setCustomFoods] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const searching = query.trim().length > 0;
  const catalog = [...customFoods, ...FOODS];
  const matches = searching ? matchingFoods(query, catalog) : [];
  const results = searching ? matches.slice(0, SEARCH_FOOD_LIMIT) : searchFoods('');

  useEffect(() => {
    let active = true;
    api.ingredients().then(
      (list) => active && setCustomFoods(list.map(asFood)),
      () => {},
    );
    return () => {
      active = false;
    };
  }, []);

  function startCustom() {
    setCustom({ name: query.trim(), kcalPer100g: '', proteinPer100g: '', carbsPer100g: '', fatPer100g: '' });
    setError('');
  }

  function readCustom() {
    if (!custom.name.trim()) {
      setError('Skriv et navn på ingrediensen.');
      return null;
    }
    const item = { name: custom.name.trim(), grams: 100 };
    for (const [key, label, max] of FIELDS) {
      const raw = custom[key].trim();
      const value = raw === '' && key !== 'kcalPer100g' ? 0 : parseDecimal(raw);
      if (!(value >= 0 && value <= max)) {
        setError(`${label} skal være mellem 0 og ${max}.`);
        return null;
      }
      item[key] = value;
    }
    return item;
  }

  async function submitCustom(event) {
    event.preventDefault();
    const item = readCustom();
    if (!item) return;
    setSaving(true);
    setError('');
    try {
      const saved = await api.saveIngredient(item);
      setCustomFoods((list) => {
        const next = asFood(saved);
        const without = list.filter((food) => food.id !== next.id);
        return [next, ...without];
      });
      onAdd(item);
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  function addWithoutSaving() {
    const item = readCustom();
    if (item) onAdd(item);
  }

  const customPreview = !searching ? customFoods.slice(0, 6) : [];

  return (
    <section className="card stack picker" aria-label="Tilføj ingrediens">
      <div className="row">
        <h2 className="grow">{custom ? 'Egen ingrediens' : 'Tilføj ingrediens'}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Luk">×</button>
      </div>

      {custom ? (
        <form className="stack" onSubmit={submitCustom} noValidate>
          <label className="field">
            <span>Navn</span>
            <input value={custom.name} maxLength={80} autoFocus={!custom.name}
              onChange={(e) => setCustom({ ...custom, name: e.target.value })} />
          </label>
          <p className="muted small-text">Næringsindhold pr. 100 g. Gemte varer kan vælges af alle profiler.</p>
          <div className="grid-2">
            {FIELDS.map(([key, label]) => (
              <label key={key} className="field">
                <span>{label}</span>
                <input value={custom[key]} inputMode="decimal" placeholder="0"
                  onChange={(e) => setCustom({ ...custom, [key]: e.target.value })} />
              </label>
            ))}
          </div>
          {error && <p className="notice error" role="alert">{error}</p>}
          <div className="row">
            <button type="button" className="btn grow" onClick={() => setCustom(null)}>Tilbage</button>
            <button type="submit" className="btn primary grow" disabled={saving}>
              {saving ? 'Gemmer…' : 'Gem og tilføj'}
            </button>
          </div>
          <button type="button" className="btn ghost block-btn" onClick={addWithoutSaving} disabled={saving}>
            Tilføj kun til måltidet
          </button>
        </form>
      ) : (
        <>
          <label className="field">
            <span className="sr-only">Søg efter ingrediens</span>
            <input type="search" value={query} placeholder="Søg, fx skyr eller pølse" autoFocus
              onChange={(e) => setQuery(e.target.value)} />
          </label>
          {!searching && (
            <p className="muted small-text">
              Søg blandt {FOODS.length} varer
              {customFoods.length > 0 ? ` og ${customFoods.length} egne` : ''}
              , eller vælg et forslag.
            </p>
          )}
          {searching && results.length === 0 && <p className="muted">Ingen resultater. Opret ingrediensen selv.</p>}
          {searching && results.length > 0 && (
            <p className="muted small-text">
              {matches.length === 1 ? '1 resultat' : `${matches.length} resultater`}
              {matches.length > results.length ? `. Viser de ${results.length} bedste.` : ''}
            </p>
          )}
          {!searching && customPreview.length > 0 && (
            <div className="stack">
              <p className="muted small-text">Egne ingredienser</p>
              <ul className="food-list compact-food-list">
                {customPreview.map((food) => (
                  <li key={foodKey(food)}>
                    <button type="button" className="food" onClick={() => onAdd({ ...food, grams: food.defaultGrams })}>
                      <span className="grow">{food.name}</span>
                      <span className="muted small-text nowrap">{kcal(food.kcalPer100g)} kcal/100 g</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <ul className="food-list">
            {results.map((food) => (
              <li key={foodKey(food)}>
                <button type="button" className="food" onClick={() => onAdd({ ...food, grams: food.defaultGrams })}>
                  <span className="grow">
                    {food.name}
                    {food.custom && <span className="muted small-text"> · egen</span>}
                  </span>
                  <span className="muted small-text nowrap">{kcal(food.kcalPer100g)} kcal/100 g</span>
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="btn dashed block-btn" onClick={startCustom}>
            + Opret egen ingrediens
          </button>
        </>
      )}
    </section>
  );
}
