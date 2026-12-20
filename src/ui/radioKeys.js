/**
 * Arrow keys for a role="radiogroup": move to the previous or next option and choose it,
 * the way native radio buttons behave. Each group is one Tab stop (only the chosen option has tabIndex 0).
 */
export function radioKeys(e) {
  const keys = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1, Home: 'first', End: 'last' };
  const step = keys[e.key];
  if (step === undefined) return;
  const radios = [...e.currentTarget.querySelectorAll('[role="radio"]:not([disabled])')];
  if (!radios.length) return;
  e.preventDefault();
  const at = Math.max(0, radios.indexOf(document.activeElement));
  let next;
  if (step === 'first') next = 0;
  else if (step === 'last') next = radios.length - 1;
  else next = (at + step + radios.length) % radios.length;
  radios[next].focus();
  radios[next].click();
}
