import { grams } from './format.js';

export function Macros({ totals }) {
  return (
    <dl className="macros">
      <div className="macro protein">
        <dt>Protein</dt>
        <dd>{grams(totals.protein)} g</dd>
      </div>
      <div className="macro carbs">
        <dt>Kulhydrat</dt>
        <dd>{grams(totals.carbs)} g</dd>
      </div>
      <div className="macro fat">
        <dt>Fedt</dt>
        <dd>{grams(totals.fat)} g</dd>
      </div>
    </dl>
  );
}

export function macroLine(totals) {
  return `P ${grams(totals.protein)} · K ${grams(totals.carbs)} · F ${grams(totals.fat)} g`;
}

export function TopBar({ title, onBack, action }) {
  return (
    <header className="topbar">
      <button className="icon-btn" onClick={onBack} aria-label="Tilbage">‹</button>
      <h1 className="grow">{title}</h1>
      {action}
    </header>
  );
}
