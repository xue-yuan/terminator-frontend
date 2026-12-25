// The holidays: from 20 December to New Year's Day (the device's clock) every
// theme gets the festive touches, and the Christmas theme has them all year:
// Christmas confetti (lib/celebrate.js), Jingle Bells for the finish fanfare
// (lib/sound.js) and a greeting on Today. Pure, so it takes the theme
// (lib/theme.js palette()) rather than reading it.

/** 20 December to 1 January. */
export function inSeason(d = new Date()) {
  const month = d.getMonth();
  return (month === 11 && d.getDate() >= 20) || (month === 0 && d.getDate() === 1);
}

/** Festive touches on: the Christmas theme, or the holidays. */
export const isFestive = (theme, d = new Date()) => theme === 'christmas' || inSeason(d);

/**
 * Today's greeting: "Merry Christmas" until Boxing Day, "Happy Holidays" after,
 * "Happy New Year" on 31 December and 1 January. The Christmas theme says
 * "Merry Christmas" the rest of the year. Null when not festive.
 */
export function greeting(theme, d = new Date()) {
  if (!inSeason(d)) return theme === 'christmas' ? 'Merry Christmas' : null;
  if (d.getMonth() === 0 || d.getDate() === 31) return 'Happy New Year';
  return d.getDate() <= 26 ? 'Merry Christmas' : 'Happy Holidays';
}
