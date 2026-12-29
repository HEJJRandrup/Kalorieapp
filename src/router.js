export function parseRoute(hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  if (parts[0] === 'profil' && /^\d+$/.test(parts[1] ?? '')) {
    const profileId = Number(parts[1]);
    if (parts[2] === 'nyt') return { view: 'meal', profileId, mealId: null };
    if (parts[2] === 'maaltid' && /^\d+$/.test(parts[3] ?? '')) {
      return { view: 'meal', profileId, mealId: Number(parts[3]) };
    }
    if (parts[2] === 'indstillinger') return { view: 'settings', profileId };
    return { view: 'day', profileId };
  }
  return { view: 'start' };
}

export function navigate(path, { replace = false } = {}) {
  const hash = `#${path}`;
  if (replace) {
    window.history.replaceState(null, '', hash);
    window.dispatchEvent(new HashChangeEvent('hashchange'));
  } else {
    window.location.hash = hash;
  }
}
