const keyFor = (slug) => `baby-registry-guest-${slug || 'registry'}`;

export function loadGuest(slug) {
  try {
    const raw = localStorage.getItem(keyFor(slug));
    const parsed = raw ? JSON.parse(raw) : null;
    return {
      name: typeof parsed?.name === 'string' ? parsed.name : '',
      email: typeof parsed?.email === 'string' ? parsed.email : ''
    };
  } catch {
    return { name: '', email: '' };
  }
}

export function saveGuest(slug, guest) {
  const previous = loadGuest(slug);
  const next = {
    name: String(guest?.name || previous.name || '').trim().slice(0, 80),
    email: String(guest?.email || previous.email || '').trim().slice(0, 160)
  };
  try {
    localStorage.setItem(keyFor(slug), JSON.stringify(next));
  } catch { /* storage unavailable */ }
  return next;
}

export function validGuestEmail(value) {
  return !String(value || '').trim() || /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(value).trim());
}
