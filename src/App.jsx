import { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';
import { navigate, parseRoute } from './router.js';
import { toDateKey } from './format.js';
import ProfilePicker from './ProfilePicker.jsx';
import DayOverview from './DayOverview.jsx';
import MealEditor from './MealEditor.jsx';
import Settings from './Settings.jsx';

export default function App() {
  const [route, setRoute] = useState(() => parseRoute(window.location.hash));
  const [profiles, setProfiles] = useState(null);
  const [status, setStatus] = useState(null);
  const [error, setError] = useState('');
  const [date, setDate] = useState(() => toDateKey());

  useEffect(() => {
    const onChange = () => {
      setRoute(parseRoute(window.location.hash));
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onChange);
    return () => window.removeEventListener('hashchange', onChange);
  }, []);

  const load = useCallback(async () => {
    setError('');
    try {
      const [list, s] = await Promise.all([api.profiles(), api.status()]);
      setProfiles(list);
      setStatus(s);
    } catch (err) {
      setError(err.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const upsertProfile = (profile) =>
    setProfiles((list) =>
      list.some((p) => p.id === profile.id) ? list.map((p) => (p.id === profile.id ? profile : p)) : [...list, profile],
    );

  if (!profiles) {
    return (
      <main className="screen center">
        {error ? (
          <>
            <p className="notice error" role="alert">{error}</p>
            <button className="btn primary" onClick={load}>Prøv igen</button>
          </>
        ) : (
          <p className="muted">Indlæser…</p>
        )}
      </main>
    );
  }

  const profile = route.profileId ? profiles.find((p) => p.id === route.profileId) : null;

  if (!profile) {
    return (
      <ProfilePicker
        profiles={profiles}
        onSelect={(p) => {
          setDate(toDateKey());
          navigate(`/profil/${p.id}`);
        }}
        onCreated={upsertProfile}
      />
    );
  }

  const back = () => navigate(`/profil/${profile.id}`, { replace: true });

  if (route.view === 'meal') {
    return (
      <MealEditor
        key={`${profile.id}-${route.mealId ?? 'new'}`}
        profile={profile}
        mealId={route.mealId}
        date={date}
        status={status}
        onDone={back}
      />
    );
  }

  if (route.view === 'settings') {
    return (
      <Settings
        key={profile.id}
        profile={profile}
        onSaved={(p) => {
          upsertProfile(p);
          back();
        }}
        onUpdated={upsertProfile}
        onDeleted={() => {
          setProfiles((list) => list.filter((p) => p.id !== profile.id));
          navigate('/', { replace: true });
        }}
        onCancel={back}
      />
    );
  }

  return <DayOverview key={profile.id} profile={profile} date={date} onDateChange={setDate} />;
}
