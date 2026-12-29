import { useEffect, useRef, useState } from 'react';
import { api } from './api.js';
import { Macros, TopBar } from './components.jsx';
import IngredientPicker from './IngredientPicker.jsx';
import { MEAL_TYPES, defaultMealType, isMealType } from '../shared/mealTypes.js';
import { grams, kcal } from './format.js';
import { prepareImage } from './image.js';
import { MAX_GRAMS, itemNutrition, parseDecimal, sumNutrition } from '../shared/nutrition.js';

let nextKey = 0;
function toDraft(item) {
  const maengdeLabel = item.maengdeLabel ?? '';
  return {
    key: ++nextKey,
    name: item.name,
    maengdeLabel,
    initialGrams: maengdeLabel ? item.grams : null,
    gramsText: String(item.grams).replace('.', ','),
    kcalPer100g: item.kcalPer100g,
    proteinPer100g: item.proteinPer100g,
    carbsPer100g: item.carbsPer100g,
    fatPer100g: item.fatPer100g,
  };
}

function gramsOf(item) {
  const value = parseDecimal(item.gramsText);
  return value > 0 && value <= MAX_GRAMS ? value : 0;
}

function asItem(item) {
  return { ...item, grams: gramsOf(item) };
}

function weightAdjusted(item) {
  if (item.initialGrams == null) return false;
  return Math.abs(gramsOf(item) - item.initialGrams) > 0.05;
}

export default function MealEditor({ profile, mealId, date, status, onDone }) {
  const [name, setName] = useState(() => (mealId ? '' : defaultMealType()));
  const [legacyName, setLegacyName] = useState('');
  const [mealDate, setMealDate] = useState(date);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(Boolean(mealId));
  const [loadError, setLoadError] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [picking, setPicking] = useState(false);
  const [photo, setPhoto] = useState(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [photoDone, setPhotoDone] = useState(false);
  const cameraRef = useRef(null);
  const uploadRef = useRef(null);
  const pickerRef = useRef(null);

  const visionEnabled = Boolean(status?.visionEnabled);
  const keyName = status?.visionKeyName || 'GEMINI_API_KEY';

  useEffect(() => {
    if (!mealId) return;
    let active = true;
    api.meal(profile.id, mealId).then(
      (meal) => {
        if (!active) return;
        if (isMealType(meal.name)) {
          setName(meal.name);
        } else {
          setLegacyName(meal.name);
          setName(defaultMealType());
        }
        setMealDate(meal.date);
        setItems(meal.items.map(toDraft));
        setLoading(false);
      },
      (err) => {
        if (!active) return;
        setLoadError(err.message);
        setLoading(false);
      },
    );
    return () => {
      active = false;
    };
  }, [mealId, profile.id]);

  useEffect(() => {
    if (picking) pickerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [picking]);

  async function analyze(image) {
    setAnalyzing(true);
    setPhotoError('');
    setPhotoDone(false);
    try {
      const result = await api.analyze(image);
      setItems((list) => [...list, ...result.ingredients.map(toDraft)]);
      setPhotoDone(true);
    } catch (err) {
      setPhotoError(err.message);
    } finally {
      setAnalyzing(false);
    }
  }

  async function onFile(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoError('');
    setPhotoDone(false);
    try {
      const image = await prepareImage(file);
      setPhoto(image);
      if (visionEnabled) await analyze(image);
    } catch (err) {
      setPhotoError(err.message);
    }
  }

  function update(key, patch) {
    setItems((list) => list.map((item) => (item.key === key ? { ...item, ...patch } : item)));
  }

  function step(item, delta) {
    const next = Math.min(MAX_GRAMS, Math.max(1, Math.round(gramsOf(item) + delta)));
    update(item.key, { gramsText: String(next) });
  }

  function add(item) {
    setItems((list) => [...list, toDraft(item)]);
    setPicking(false);
    setError('');
  }

  async function save() {
    if (!isMealType(name)) return setError('Vælg en måltidstype.');
    if (items.length === 0) return setError('Tilføj mindst én ingrediens.');
    const invalid = items.find((item) => gramsOf(item) < 0.1);
    if (invalid) return setError(`Angiv en vægt mellem 1 og ${MAX_GRAMS} g for ${invalid.name}.`);
    const body = {
      name: name.trim(),
      date: mealDate,
      items: items.map(({ key, gramsText, initialGrams, ...item }) => {
        const grams = parseDecimal(gramsText);
        const keepMaengde =
          item.maengdeLabel &&
          !(initialGrams != null && Math.abs(grams - initialGrams) > 0.05);
        return {
          ...item,
          grams,
          maengdeLabel: keepMaengde ? item.maengdeLabel : null,
        };
      }),
    };
    setSaving(true);
    setError('');
    try {
      if (mealId) await api.updateMeal(profile.id, mealId, body);
      else await api.createMeal(profile.id, body);
      onDone();
    } catch (err) {
      setError(err.message);
      setSaving(false);
    }
  }

  const title = mealId ? 'Rediger måltid' : 'Nyt måltid';

  if (loading || loadError) {
    return (
      <main className="screen">
        <TopBar title={title} onBack={onDone} />
        {loadError ? <p className="notice error" role="alert">{loadError}</p> : <p className="muted">Indlæser…</p>}
      </main>
    );
  }

  const totals = sumNutrition(items.map(asItem));

  return (
    <main className="screen with-footer">
      <TopBar title={title} onBack={onDone} />

      <section className="card stack" aria-labelledby="photo-title">
        <h2 id="photo-title">Billede af måltidet</h2>
        {!visionEnabled && (
          <p className="notice warn" role="status">
            <strong>Billedanalyse er ikke slået til.</strong> Analysen kræver API-nøglen <code>{keyName}</code> på
            serveren. Du kan stadig tilføje og rette ingredienser manuelt herunder.
          </p>
        )}
        {photo && <img className="photo" src={photo} alt="Billede af måltidet" />}
        {analyzing && <p className="notice info" role="status">Analyserer billedet…</p>}
        {photoDone && (
          <p className="notice ok" role="status">
            Varerne er tilføjet med mængde og næring. Ret vægten i gram, hvis estimatet skal justeres, før du gemmer.
          </p>
        )}
        {photoError && (
          <div className="notice error" role="alert">
            {photoError}
            {photo && visionEnabled && (
              <button className="link-btn" onClick={() => analyze(photo)}>Prøv igen</button>
            )}
          </div>
        )}
        <div className="row">
          <button className="btn grow" disabled={analyzing} onClick={() => cameraRef.current.click()}>
            Tag billede
          </button>
          <button className="btn grow" disabled={analyzing} onClick={() => uploadRef.current.click()}>
            Vælg billede
          </button>
        </div>
        <input ref={cameraRef} type="file" accept="image/*" capture="environment" hidden onChange={onFile} data-testid="camera-input" />
        <input ref={uploadRef} type="file" accept="image/*" hidden onChange={onFile} data-testid="upload-input" />
      </section>

      <section className="stack" aria-labelledby="meal-type-title">
        <h2 id="meal-type-title">Måltidstype</h2>
        {legacyName && (
          <p className="muted small-text">
            Gemt som «{legacyName}». Vælg en af typerne herunder, når du gemmer igen.
          </p>
        )}
        <div className="meal-type-grid" role="group" aria-labelledby="meal-type-title">
          {MEAL_TYPES.map((type) => (
            <button
              key={type}
              type="button"
              className="meal-type-btn"
              aria-pressed={name === type}
              onClick={() => setName(type)}
            >
              {type}
            </button>
          ))}
        </div>
      </section>

      <section aria-labelledby="items-title" className="stack">
        <h2 id="items-title" className="section-title">Ingredienser</h2>
        {items.length === 0 && !picking && (
          <p className="empty">
            {visionEnabled ? 'Tag et billede, eller tilføj ingredienser selv.' : 'Tilføj de ingredienser, du har spist.'}
          </p>
        )}
        <ul className="item-list">
          {items.map((item) => {
            const n = itemNutrition(asItem(item));
            const invalid = gramsOf(item) < 0.1;
            const adjusted = weightAdjusted(item);
            return (
              <li key={item.key} className="card item">
                <div className="row item-head">
                  <strong className="grow">{item.name}</strong>
                  <button
                    className="icon-btn subtle"
                    onClick={() => setItems((list) => list.filter((i) => i.key !== item.key))}
                    aria-label={`Fjern ${item.name}`}
                  >
                    ×
                  </button>
                </div>
                {item.maengdeLabel && !adjusted && (
                  <p className="item-maengde muted small-text">
                    <span className="item-label">Mængde:</span> {item.maengdeLabel}
                  </p>
                )}
                {item.maengdeLabel && adjusted && (
                  <p className="item-maengde-note muted small-text">Vægt justeret fra estimat ({item.maengdeLabel})</p>
                )}
                <dl className="item-nutrients">
                  <div>
                    <dt>Kalorier</dt>
                    <dd>{kcal(n.kcal)} kcal</dd>
                  </div>
                  <div>
                    <dt>Protein</dt>
                    <dd>{grams(n.protein)} g</dd>
                  </div>
                  <div>
                    <dt>Kulhydrater</dt>
                    <dd>{grams(n.carbs)} g</dd>
                  </div>
                  <div>
                    <dt>Fedt</dt>
                    <dd>{grams(n.fat)} g</dd>
                  </div>
                </dl>
                <div className="stepper-wrap">
                  <div className="stepper">
                    <button className="icon-btn" onClick={() => step(item, -10)} aria-label={`10 g mindre ${item.name}`}>−</button>
                    <div className="stepper-field">
                      <span className="grams-label">Vægt (gram)</span>
                      <label className="grams-input">
                        <span className="sr-only">Vægt for {item.name} i gram</span>
                        <input
                          value={item.gramsText}
                          inputMode="decimal"
                          aria-invalid={invalid}
                          onChange={(e) => update(item.key, { gramsText: e.target.value })}
                        />
                        <span className="grams-suffix" aria-hidden="true">g</span>
                      </label>
                    </div>
                    <button className="icon-btn" onClick={() => step(item, 10)} aria-label={`10 g mere ${item.name}`}>+</button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>

        <div ref={pickerRef}>
          {picking ? (
            <IngredientPicker onAdd={add} onClose={() => setPicking(false)} />
          ) : (
            <button className="btn dashed block-btn" onClick={() => setPicking(true)}>+ Tilføj ingrediens</button>
          )}
        </div>
      </section>

      {items.length > 0 && (
        <section className="card stack" aria-label="Måltid i alt">
          <div className="row">
            <h2 className="grow">I alt</h2>
            <strong className="total" data-testid="meal-total">{kcal(totals.kcal)} kcal</strong>
          </div>
          <Macros totals={totals} />
        </section>
      )}

      <div className="footer">
        {error && <p className="notice error" role="alert">{error}</p>}
        <button className="btn primary block-btn large" onClick={save} disabled={saving || analyzing}>
          {saving ? 'Gemmer…' : 'Gem måltid'}
        </button>
      </div>
    </main>
  );
}
