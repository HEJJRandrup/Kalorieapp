import { useState } from 'react';
import { FOODS, SEARCH_FOOD_LIMIT, matchingFoods, searchFoods } from '../shared/foods.js';
import { NUTRIENT_LIMITS, parseDecimal } from '../shared/nutrition.js';
import { kcal } from './format.js';

const FIELDS = [
  ['kcalPer100g', 'Kalorier (kcal)', NUTRIENT_LIMITS.kcal],
  ['proteinPer100g', 'Protein (g)', NUTRIENT_LIMITS.protein],
  ['carbsPer100g', 'Kulhydrat (g)', NUTRIENT_LIMITS.carbs],
  ['fatPer100g', 'Fedt (g)', NUTRIENT_LIMITS.fat],
];

export default function IngredientPicker({ onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState(null);
  const [error, setError] = useState('');
  const searching = query.trim().length > 0;
  const matches = searching ? matchingFoods(query) : [];
  const results = searching ? matches.slice(0, SEARCH_FOOD_LIMIT) : searchFoods('');

  function startCustom() {
    setCustom({ name: query.trim(), kcalPer100g: '', proteinPer100g: '', carbsPer100g: '', fatPer100g: '' });
    setError('');
  }

  function submitCustom(event) {
    event.preventDefault();
    if (!custom.name.trim()) return setError('Skriv et navn på ingrediensen.');
    const item = { name: custom.name.trim(), grams: 100 };
    for (const [key, label, max] of FIELDS) {
      const raw = custom[key].trim();
      const value = raw === '' && key !== 'kcalPer100g' ? 0 : parseDecimal(raw);
      if (!(value >= 0 && value <= max)) return setError(`${label} skal være mellem 0 og ${max}.`);
      item[key] = value;
    }
    onAdd(item);
  }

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
          <p className="muted small-text">Næringsindhold pr. 100 g</p>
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
            <button type="submit" className="btn primary grow">Tilføj</button>
          </div>
        </form>
      ) : (
        <>
          <label className="field">
            <span className="sr-only">Søg efter ingrediens</span>
            <input type="search" value={query} placeholder="Søg, fx skyr eller pølse" autoFocus
              onChange={(e) => setQuery(e.target.value)} />
          </label>
          {!searching && (
            <p className="muted small-text">Søg blandt {FOODS.length} varer, eller vælg et forslag.</p>
          )}
          {searching && results.length === 0 && <p className="muted">Ingen resultater. Opret ingrediensen selv.</p>}
          {searching && results.length > 0 && (
            <p className="muted small-text">
              {matches.length === 1 ? '1 resultat' : `${matches.length} resultater`}
              {matches.length > results.length ? `. Viser de ${results.length} bedste.` : ''}
            </p>
          )}
          <ul className="food-list">
            {results.map(({ defaultGrams, ...food }) => (
              <li key={food.name}>
                <button type="button" className="food" onClick={() => onAdd({ ...food, grams: defaultGrams })}>
                  <span className="grow">{food.name}</span>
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
