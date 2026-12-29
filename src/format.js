const whole = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 0 });
const oneDecimal = new Intl.NumberFormat('da-DK', { maximumFractionDigits: 1 });

export const kcal = (value) => whole.format(Math.round(value));
export const grams = (value) => oneDecimal.format(value);

export function toDateKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function fromKey(key) {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function shiftDate(key, days) {
  const date = fromKey(key);
  date.setDate(date.getDate() + days);
  return toDateKey(date);
}

export function dateLabel(key) {
  const today = toDateKey();
  if (key === today) return 'I dag';
  if (key === shiftDate(today, -1)) return 'I går';
  return fromKey(key).toLocaleDateString('da-DK', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' });
}

export function defaultMealName(now = new Date()) {
  const hour = now.getHours();
  if (hour < 10) return 'Morgenmad';
  if (hour < 14) return 'Frokost';
  if (hour < 17) return 'Mellemmåltid';
  if (hour < 21) return 'Aftensmad';
  return 'Snack';
}
