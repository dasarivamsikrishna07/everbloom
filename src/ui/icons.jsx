// Line icons drawn for Everbloom on a 24px grid: 1.6 stroke, round caps, soft botanical curves.
const S = {
  width: 20, height: 20, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 1.6, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: 'false',
};
const small = { ...S, width: 16, height: 16 };

/* Dock */
export const IconLook = () => (
  <svg {...S}><path d="M2.8 12.2C5 8 8.3 5.8 12 5.8s7 2.2 9.2 6.4C19 16.2 15.7 18.4 12 18.4s-7-2.2-9.2-6.2Z" /><circle cx="12" cy="12" r="3" /><path d="M12 10.4a1.6 1.6 0 0 1 1.6 1.6" /></svg>
);
export const IconPlant = () => (
  <svg {...S}><path d="M12 20.5V11" /><path d="M12 13.2c0-4.3 2.9-7.2 7.6-7.4.1 4.6-2.9 7.4-7.6 7.4Z" /><path d="M12 15.6c-.1-3.5-2.4-5.8-6.2-5.9-.1 3.7 2.3 5.9 6.2 5.9Z" /><path d="M7.5 20.5h9" /></svg>
);
export const IconStars = () => (
  <svg {...S}><path d="M14.5 3.5c.4 2.9 1.6 4.1 4.5 4.5-2.9.4-4.1 1.6-4.5 4.5-.4-2.9-1.6-4.1-4.5-4.5 2.9-.4 4.1-1.6 4.5-4.5Z" /><path d="M7 12.5c.3 1.9 1.1 2.7 3 3-1.9.3-2.7 1.1-3 3-.3-1.9-1.1-2.7-3-3 1.9-.3 2.7-1.1 3-3Z" /><path d="M17 16.8v.01M5.5 5.5v.01" strokeWidth="2.2" /></svg>
);
export const IconShare = () => (
  <svg {...S}><path d="M12 14.5V3.8" /><path d="m8.2 7.4 3.8-3.8 3.8 3.8" /><path d="M8 10.5H6.8a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h10.4a2 2 0 0 0 2-2v-6a2 2 0 0 0-2-2H16" /></svg>
);
export const IconVideo = () => (
  <svg {...S}><rect x="3" y="6.5" width="12.5" height="11" rx="3" /><path d="m15.5 10.6 4.1-2.5c.6-.4 1.4.1 1.4.8v6.2c0 .7-.8 1.2-1.4.8l-4.1-2.5" /><circle cx="7.4" cy="10.4" r=".9" fill="currentColor" stroke="none" /></svg>
);
export const IconSoundOn = () => (
  <svg {...S}><path d="M4.5 9.6h2.7l4.3-3.7v12.2l-4.3-3.7H4.5a1 1 0 0 1-1-1V10.6a1 1 0 0 1 1-1Z" /><path d="M15.2 9.3a4 4 0 0 1 0 5.4" /><path d="M17.9 6.8a7.6 7.6 0 0 1 0 10.4" /></svg>
);
export const IconSoundOff = () => (
  <svg {...S}><path d="M4.5 9.6h2.7l4.3-3.7v12.2l-4.3-3.7H4.5a1 1 0 0 1-1-1V10.6a1 1 0 0 1 1-1Z" /><path d="m15.6 9.8 4.4 4.4M20 9.8l-4.4 4.4" /></svg>
);

/* Small chrome */
export const IconClose = () => (
  <svg {...small}><path d="M6.5 6.5l11 11M17.5 6.5l-11 11" /></svg>
);
export const IconSun = () => (
  <svg {...small}><circle cx="12" cy="12" r="3.8" /><path d="M12 2.8v2.1M12 19.1v2.1M2.8 12h2.1M19.1 12h2.1M5.5 5.5 7 7M17 17l1.5 1.5M5.5 18.5 7 17M17 7l1.5-1.5" /></svg>
);
export const IconMoon = () => (
  <svg {...small}><path d="M19.6 14.6A8 8 0 0 1 9.4 4.4a8 8 0 1 0 10.2 10.2Z" /><path d="M16.5 4.5v.01M19.5 8v.01" strokeWidth="2.2" /></svg>
);

/* Garden tools */
export const IconSeed = () => (
  <svg {...small}><path d="M12 20c-4 0-6.5-3-6.5-6.6C5.5 9 9 5.2 12 3.8c3 1.4 6.5 5.2 6.5 9.6C18.5 17 16 20 12 20Z" /><path d="M12 8.5v8" /></svg>
);
export const IconWater = () => (
  <svg {...small}><path d="M5 10.5h9.5v6.5a2.5 2.5 0 0 1-2.5 2.5H7.5A2.5 2.5 0 0 1 5 17Z" /><path d="M14.5 12.5 20 8.5" /><path d="M19 7.2l2 2.6" /><path d="M7 10.5c0-2.2 1.5-4 3-4s3 1.8 3 4" /></svg>
);
export const IconDig = () => (
  <svg {...small}><path d="M14.2 9.8 19.5 4.5" /><path d="M18 3l3 3" /><path d="M13.6 7.8l2.6 2.6-1.5 5.3a2.5 2.5 0 0 1-1.4 1.6L6 20l2.7-7.3a2.5 2.5 0 0 1 1.6-1.4Z" /></svg>
);

/* Weather */
export const IconClear = IconSun;
export const IconCloudy = () => (
  <svg {...small}><path d="M7 18.5h10a3.8 3.8 0 0 0 .4-7.6A5.5 5.5 0 0 0 6.9 9.6 4.5 4.5 0 0 0 7 18.5Z" /></svg>
);
export const IconRain = () => (
  <svg {...small}><path d="M7.2 14.5h9.6a3.4 3.4 0 0 0 .3-6.8 5 5 0 0 0-9.7-1.1 4 4 0 0 0-.2 7.9Z" /><path d="M8.5 17.5 7.5 20M12.5 17.5l-1 2.5M16.5 17.5l-1 2.5" /></svg>
);
export const IconStorm = () => (
  <svg {...small}><path d="M7.2 14.5h9.6a3.4 3.4 0 0 0 .3-6.8 5 5 0 0 0-9.7-1.1 4 4 0 0 0-.2 7.9Z" /><path d="m12.8 14.5-2.3 3.5h3l-2 3" /></svg>
);
export const IconSnow = () => (
  <svg {...small}><path d="M12 3.5v17M4.6 7.75l14.8 8.5M4.6 16.25l14.8-8.5" /><path d="m10 5 2 1.6L14 5M10 19l2-1.6 2 1.6" /></svg>
);
export const IconFog = () => (
  <svg {...small}><path d="M4 9h12.5M6.5 13H20M4 17h11" /></svg>
);
export const IconLive = () => (
  <svg {...small}><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.3" /></svg>
);

/** A drawn sprig that sits beside the wordmark. */
export const Sprig = (props) => (
  <svg width="30" height="34" viewBox="0 0 30 34" fill="none" aria-hidden focusable="false" {...props}>
    <path d="M6 32C9 22 13.5 13 23 3" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" />
    <path d="M10.6 21.6C7 20.6 5 17.7 5.2 14.2c3.5.6 5.6 3.6 5.4 7.4Z" fill="currentColor" opacity=".55" />
    <path d="M12.2 18.2c.6-3.6 3.2-5.9 6.7-6-.3 3.6-3 5.9-6.7 6Z" fill="currentColor" opacity=".7" />
    <path d="M15.8 11.6c-2.8-1.6-3.7-4.6-2.6-7.6 2.9 1.4 3.9 4.4 2.6 7.6Z" fill="currentColor" opacity=".45" />
    <circle cx="23.4" cy="2.9" r="2.1" fill="var(--blush)" />
  </svg>
);
