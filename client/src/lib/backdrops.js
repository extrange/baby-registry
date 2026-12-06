import { assetUrl } from '../api.js';

export const EXPECTING_BACKDROP = 'https://cdn.pixabay.com/photo/2021/04/18/17/03/pregnant-6189040_1280.jpg';
export const BABY_BACKDROP = 'https://images.unsplash.com/photo-1582486225644-aeacf6aa0b1b?w=500&auto=format&fit=crop&q=60&ixlib=rb-4.1.0&ixid=NHwxMjA3fDA%3D';
export const NO_BACKDROP = 'none';

export const BACKDROP_OPTIONS = [
  {
    id: 'none',
    label: 'No photo',
    value: NO_BACKDROP
  },
  {
    id: 'expecting',
    label: 'Expecting',
    value: EXPECTING_BACKDROP
  },
  {
    id: 'baby',
    label: 'Baby',
    value: BABY_BACKDROP
  }
];

export const isLogoBackdrop = (value) => value === 'logo';

export function hasBackdrop(value) {
  return !!value && value !== NO_BACKDROP;
}

export function defaultBackdropForMode(mode) {
  return mode === 'born' ? BABY_BACKDROP : EXPECTING_BACKDROP;
}

export function backdropForModeChange(current, previousMode, nextMode) {
  const previousDefault = defaultBackdropForMode(previousMode);
  const nextDefault = defaultBackdropForMode(nextMode);
  if (!current || current === NO_BACKDROP) return current;
  if (current === previousDefault || current === nextDefault) return nextDefault;
  return current;
}

export function backdropPanelStyle(value) {
  if (!hasBackdrop(value) || isLogoBackdrop(value)) return undefined;
  return { '--wish-photo': `url("${assetUrl(value)}")` };
}
