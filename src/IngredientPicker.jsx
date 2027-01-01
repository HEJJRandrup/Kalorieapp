import { useEffect, useRef, useState } from 'react';
import { FOODS, SEARCH_FOOD_LIMIT, matchingFoods, searchFoods } from '../shared/foods.js';
import { NUTRIENT_LIMITS, parseDecimal } from '../shared/nutrition.js';
import { api } from './api.js';
import BarcodeScanner from './BarcodeScanner.jsx';
import { grams, kcal } from './format.js';

const FIELDS = [
  ['kcalPer100g', 'Kalorier (kcal)', NUTRIENT_LIMITS.kcal],
  ['proteinPer100g', 'Protein (g)', NUTRIENT_LIMITS.protein],
  ['carbsPer100g', 'Kulhydrat (g)', NUTRIENT_LIMITS.carbs],
  ['fatPer100g', 'Fedt (g)', NUTRIENT_LIMITS.fat],
];

const MIN_WEB_QUERY = 3;
const SEARCH_DEBOUNCE_MS = 700;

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

function fieldText(value) {
  if (value == null || value === '') return '';
  return String(value).replace('.', ',');
}

function macroLine(item) {
  const parts = [
    item.proteinPer100g == null ? null : `P ${grams(item.proteinPer100g)} g`,
    item.carbsPer100g == null ? null : `K ${grams(item.carbsPer100g)} g`,
    item.fatPer100g == null ? null : `F ${grams(item.fatPer100g)} g`,
  ].filter(Boolean);
  return parts.join(' · ');
}

export default function IngredientPicker({ onAdd, onClose }) {
  const [query, setQuery] = useState('');
  const [custom, setCustom] = useState(null);
  const [customFoods, setCustomFoods] = useState([]);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [suggestions, setSuggestions] = useState([]);
  const [searchState, setSearchState] = useState('idle');
  const [searchError, setSearchError] = useState('');
  const [scanning, setScanning] = useState(false);
  const [barcodeBusy, setBarcodeBusy] = useState(false);
  const [barcodeError, setBarcodeError] = useState('');
  const [barcodeNotice, setBarcodeNotice] = useState('');
  const appliedName = useRef('');
  const searchSeq = useRef(0);
  const barcodeSeq = useRef(0);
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

  useEffect(() => {
    if (!custom) {
      setSuggestions([]);
      setSearchState('idle');
      setSearchError('');
      appliedName.current = '';
      return;
    }
    const name = custom.name.trim();
    if (name.length < MIN_WEB_QUERY) {
      setSuggestions([]);
      setSearchState('idle');
      setSearchError('');
      return;
    }
    if (appliedName.current === name) return;

    const seq = ++searchSeq.current;
    setSearchState('loading');
    setSearchError('');
    const timer = setTimeout(() => {
      api.searchFoods(name).then(
        (data) => {
          if (seq !== searchSeq.current) return;
          setSuggestions(Array.isArray(data?.suggestions) ? data.suggestions : []);
          setSearchState('done');
        },
        (err) => {
          if (seq !== searchSeq.current) return;
          setSuggestions([]);
          setSearchError(err.message);
          setSearchState('error');
        },
      );
    }, SEARCH_DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
    };
  }, [custom?.name, Boolean(custom)]);

  function startCustom() {
    setCustom({ name: query.trim(), kcalPer100g: '', proteinPer100g: '', carbsPer100g: '', fatPer100g: '' });
    setError('');
    setSuggestions([]);
    setSearchError('');
    setBarcodeNotice('');
    setScanning(false);
    appliedName.current = '';
  }

  function applySuggestion(item, notice = '') {
    searchSeq.current += 1;
    appliedName.current = item.name;
    setCustom({
      name: item.name,
      kcalPer100g: fieldText(item.kcalPer100g),
      proteinPer100g: fieldText(item.proteinPer100g),
      carbsPer100g: fieldText(item.carbsPer100g),
      fatPer100g: fieldText(item.fatPer100g),
    });
    setSuggestions([]);
    setSearchState('idle');
    setSearchError('');
    setError('');
    setBarcodeNotice(notice);
    setScanning(false);
  }

  function openScanner() {
    barcodeSeq.current += 1;
    setScanning(true);
    setBarcodeBusy(false);
    setBarcodeError('');
    setError('');
  }

  async function lookupBarcode(code) {
    const seq = ++barcodeSeq.current;
    setBarcodeBusy(true);
    setBarcodeError('');
    try {
      const data = await api.lookupBarcode(code);
      if (seq !== barcodeSeq.current) return;
      const suggestion = data?.suggestion;
      if (suggestion?.name) {
        const missingKcal = suggestion.kcalPer100g == null || suggestion.kcalPer100g === '';
        applySuggestion(
          suggestion,
          missingKcal
            ? 'Varen blev fundet, men næringsindholdet mangler. Udfyld tallene selv.'
            : 'Varen blev fundet via stregkoden. Ret tallene hvis det skal være, og gem.',
        );
        return;
      }
      appliedName.current = '';
      setCustom({ name: '', kcalPer100g: '', proteinPer100g: '', carbsPer100g: '', fatPer100g: '' });
      setSuggestions([]);
      setSearchState('idle');
      setSearchError('');
      setScanning(false);
      setBarcodeNotice('Stregkoden blev ikke fundet. Du kan stadig oprette varen selv.');
    } catch (err) {
      if (seq !== barcodeSeq.current) return;
      setBarcodeError(err.message);
    } finally {
      if (seq === barcodeSeq.current) setBarcodeBusy(false);
    }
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
  const webQuery = custom?.name.trim() ?? '';

  return (
    <section className="card stack picker" aria-label="Tilføj ingrediens">
      <div className="row">
        <h2 className="grow">{scanning ? 'Scan stregkode' : custom ? 'Egen ingrediens' : 'Tilføj ingrediens'}</h2>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Luk">×</button>
      </div>

      {scanning ? (
        <BarcodeScanner
          busy={barcodeBusy}
          error={barcodeError}
          onLookup={lookupBarcode}
          onCancel={() => {
            barcodeSeq.current += 1;
            setScanning(false);
            setBarcodeBusy(false);
            setBarcodeError('');
          }}
        />
      ) : custom ? (
        <form className="stack" onSubmit={submitCustom} noValidate>
          <label className="field">
            <span>Navn</span>
            <input
              value={custom.name}
              maxLength={80}
              autoFocus={!custom.name}
              data-testid="custom-name"
              onChange={(e) => {
                appliedName.current = '';
                setCustom({ ...custom, name: e.target.value });
              }}
            />
          </label>
          <p className="muted small-text">
            Skriv mindst 3 tegn, så søger appen i Open Food Facts. Du kan også scanne stregkoden. Vælg et forslag, ret
            tallene hvis det skal være, og gem. Næringsindhold pr. 100 g. Gemte varer kan vælges af alle profiler.
          </p>
          <button type="button" className="btn dashed block-btn" onClick={openScanner} data-testid="scan-barcode">
            Scan stregkode
          </button>
          {barcodeNotice && (
            <p className={`notice ${barcodeNotice.includes('ikke fundet') || barcodeNotice.includes('mangler') ? 'warn' : 'ok'}`} role="status">
              {barcodeNotice}
            </p>
          )}
          {webQuery.length >= MIN_WEB_QUERY && searchState === 'loading' && (
            <p className="muted small-text" role="status">Søger efter varer…</p>
          )}
          {searchState === 'error' && (
            <p className="notice warn" role="status">{searchError}</p>
          )}
          {searchState === 'done' && suggestions.length === 0 && (
            <p className="muted small-text" role="status">Ingen forslag. Udfyld næringsindholdet selv.</p>
          )}
          {suggestions.length > 0 && (
            <div className="stack">
              <p className="muted small-text">Forslag med næringsværdier pr. 100 g</p>
              <ul className="food-list suggestion-list" data-testid="food-suggestions">
                {suggestions.map((item) => (
                  <li key={`${item.name}-${item.kcalPer100g}`}>
                    <button type="button" className="food suggestion" onClick={() => applySuggestion(item)}>
                      <span className="grow">
                        <span className="block">{item.name}</span>
                        <span className="muted small-text">{macroLine(item)}</span>
                      </span>
                      <span className="muted small-text nowrap">{kcal(item.kcalPer100g)} kcal/100 g</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid-2">
            {FIELDS.map(([key, label]) => (
              <label key={key} className="field">
                <span>{label}</span>
                <input
                  value={custom[key]}
                  inputMode="decimal"
                  placeholder="0"
                  data-testid={`custom-${key}`}
                  onChange={(e) => setCustom({ ...custom, [key]: e.target.value })}
                />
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
          <button type="button" className="btn dashed block-btn" onClick={openScanner} data-testid="scan-barcode">
            Scan stregkode
          </button>
          <button type="button" className="btn dashed block-btn" onClick={startCustom}>
            + Opret egen ingrediens
          </button>
        </>
      )}
    </section>
  );
}
