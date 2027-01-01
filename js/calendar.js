/* ═══════════════════════════════════════════════════════════════
   CALENDAR — Imperial date (always shown) + optional local calendar
   Depends on: core.js (ctx, SYSTEM, t, isDark)
   ═══════════════════════════════════════════════════════════════ */

function getImperialDate(tStdYears) {
  const EPOCH_IMP_YEAR = SYSTEM.epoch.imperialYear;
  const EPOCH_IMP_DAY  = SYSTEM.epoch.imperialDay;
  const totalImpDays = (EPOCH_IMP_DAY - 1) + tStdYears * 365.25; /* day 1 = 0.0 */
  const yearOffset = Math.floor(totalImpDays / 365);
  const dayOfYear  = Math.floor(totalImpDays % 365) + 1;
  const fracDay    = totalImpDays % 1;
  const hour   = Math.floor(fracDay * 24);
  const minute = Math.floor((fracDay * 24 - hour) * 60);
  return { year: EPOCH_IMP_YEAR + yearOffset, dayOfYear, hour, minute };
}

/* Year-and-day local calendar (no months), for a world whose year is the orbit of a named body.
   calendar: { enabled, name, yearDayOnly: true, hoursPerDay, yearBody: <body id> or daysPerYear,
               localEpoch: { year, day } }  localEpoch is the local date at the system epoch. */
function getLocalDateYearDay(tStdYears) {
  const cal = SYSTEM.calendar;
  const hpd = cal.hoursPerDay || 24;
  const dpy = cal.yearBody && periods[cal.yearBody] ? periods[cal.yearBody] * 365.25 * 24 / hpd : cal.daysPerYear;
  const total = cal.localEpoch.year * dpy + (cal.localEpoch.day - 1) + tStdYears * 365.25 * 24 / hpd;
  const year = Math.floor(total / dpy);
  const doy = total - year * dpy;
  const fracDay = doy - Math.floor(doy);
  const hour = Math.floor(fracDay * hpd);
  const minute = Math.floor((fracDay * hpd - hour) * 60);
  return { year, day: Math.floor(doy) + 1, dpy, hour, minute, hpd };
}

function getLocalDate(tStdYears) {
  const cal = SYSTEM.calendar;
  const daysPerYear = cal.monthsPerYear * cal.daysPerMonth;
  const impHoursElapsed = tStdYears * 365.25 * 24;
  const localDaysElapsed = impHoursElapsed / cal.hoursPerDay;

  const epochDays = cal.localEpoch.year * daysPerYear
                   + (cal.localEpoch.month - 1) * cal.daysPerMonth
                   + (cal.localEpoch.day - 1);

  const totalDays = epochDays + localDaysElapsed;
  const yearNum   = Math.floor(totalDays / daysPerYear);
  const dayOfYear = totalDays % daysPerYear;
  const monthIdx  = Math.floor(dayOfYear / cal.daysPerMonth);
  const dayOfMonth = Math.floor(dayOfYear % cal.daysPerMonth) + 1;

  const fracDay = dayOfYear - Math.floor(dayOfYear);
  const hour = Math.floor(fracDay * cal.hoursPerDay);
  const minute = Math.floor((fracDay * cal.hoursPerDay - hour) * 60);

  const monthName = cal.monthNames[Math.min(monthIdx, cal.monthNames.length - 1)];
  return {
    year: yearNum, monthNum: monthIdx + 1, monthName,
    day: dayOfMonth, hour, minute,
    dayOfYear: Math.floor(dayOfYear) + 1,
    daysPerYear: Math.round(daysPerYear),
    daysPerMonth: cal.daysPerMonth
  };
}

/* Time since the start date, in the largest sensible units. Imperial years are 365 days. */
function fmtElapsed(days) {
  const s = Math.max(0, Math.floor(days * 86400));
  const Y = Math.floor(s / (365 * 86400)), D = Math.floor(s % (365 * 86400) / 86400);
  const h = Math.floor(s % 86400 / 3600), m = Math.floor(s % 3600 / 60), sec = s % 60;
  const p2 = n => String(n).padStart(2, '0'), p3 = n => String(n).padStart(3, '0');   /* two digits, so the text keeps its width as it advances */
  if (Y > 0) return '+' + Y + 'y ' + p3(D) + 'd';
  if (D > 0) return '+' + p3(D) + 'd ' + p2(h) + 'h';
  if (h > 0) return '+' + p2(h) + 'h ' + p2(m) + 'm';
  return '+' + p2(m) + 'm ' + p2(sec) + 's';
}

function drawImperialDate(canvasW) {
  const dark = isDark();
  const imp  = getImperialDate(t);
  const bgFill = dark ? 'rgba(18,25,22,0.88)' : 'rgba(235,245,240,0.93)';
  const border = dark ? 'rgba(60,160,100,0.55)' : 'rgba(30,120,70,0.45)';
  const clrHdr  = dark ? '#70d090' : '#1a6040';
  const clrMain = dark ? '#c0f0d8' : '#0a2820';
  const clrSub  = dark ? '#508060' : '#407060';

  const hasLocal = SYSTEM.calendar && SYSTEM.calendar.enabled;
  const localBW = 220;
  const bw = 175, bh = 90;
  const bx = hasLocal ? (canvasW - localBW - 12 - bw - 8) : (canvasW - bw - 12);
  const by = 12;

  ctx.save();
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 8); else ctx.rect(bx, by, bw, bh);
  ctx.fillStyle = bgFill; ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke();

  ctx.fillStyle = clrHdr;
  ctx.font = '500 10px system-ui,sans-serif';
  ctx.fillText('IMPERIAL DATE', bx + 10, by + 16);

  ctx.fillStyle = clrMain;
  ctx.font = 'bold 18px system-ui,sans-serif';
  ctx.fillText('Y' + imp.year, bx + 10, by + 37);

  ctx.font = '500 13px system-ui,sans-serif';
  ctx.fillText('Day ' + String(imp.dayOfYear).padStart(3, '0') + ' of 365', bx + 10, by + 55);

  ctx.font = '13px system-ui,sans-serif';
  const hh = String(imp.hour).padStart(2,'0'), mm = String(imp.minute).padStart(2,'0');
  ctx.fillText(hh + ':' + mm + ' standard', bx + 10, by + 71);

  ctx.fillStyle = clrSub;
  ctx.font = '10px system-ui,sans-serif';
  ctx.fillText('Y' + imp.year + '.' + String(imp.dayOfYear).padStart(3,'0'), bx + 10, by + 83);
  ctx.textAlign = 'right';
  ctx.font = '500 11px system-ui,sans-serif';
  ctx.fillStyle = clrHdr;
  ctx.fillText('(' + fmtElapsed((t - startT) * 365.25) + ')', bx + bw - 10, by + 83);
  ctx.restore();
}

function drawCalendar(canvasW) {
  if (!SYSTEM.calendar || !SYSTEM.calendar.enabled) return;
  const cal = SYSTEM.calendar;
  if (cal.yearDayOnly) { drawLocalYearDay(canvasW); return; }
  const dark = isDark();
  const date = getLocalDate(t);
  const bgFill = dark ? 'rgba(20,18,30,0.88)' : 'rgba(240,238,255,0.93)';
  const border = dark ? 'rgba(160,102,204,0.55)' : 'rgba(120,70,180,0.45)';
  const clrHdr  = dark ? '#c8a0f0' : '#6030a0';
  const clrMain = dark ? '#e8e0ff' : '#1a1040';
  const clrSub  = dark ? '#9080b0' : '#7060a0';
  const accent = cal.accentMonthPrefix && date.monthName.startsWith(cal.accentMonthPrefix);
  const clrAcct = accent ? (dark ? '#f0c040' : '#b07000') : clrMain;

  const bw = 220, bh = 90, bx = canvasW - bw - 12, by = 12;
  ctx.save();
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 8); else ctx.rect(bx, by, bw, bh);
  ctx.fillStyle = bgFill; ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke();

  ctx.fillStyle = clrHdr;
  ctx.font = '500 10px system-ui,sans-serif';
  ctx.fillText((cal.name || 'LOCAL DATE').toUpperCase(), bx + 10, by + 16);

  ctx.fillStyle = clrMain;
  ctx.font = 'bold 18px system-ui,sans-serif';
  ctx.fillText('Y' + date.year, bx + 10, by + 37);

  ctx.fillStyle = clrAcct;
  ctx.font = '500 13px system-ui,sans-serif';
  ctx.fillText('Month ' + date.monthNum + ' \u2014 ' + date.monthName, bx + 10, by + 55);

  ctx.fillStyle = clrMain;
  ctx.font = '13px system-ui,sans-serif';
  ctx.fillText('Day ' + date.day + ' of ' + Math.round(date.daysPerMonth), bx + 10, by + 71);

  ctx.fillStyle = clrSub;
  ctx.font = '10px system-ui,sans-serif';
  const hh = String(date.hour).padStart(2,'0'), mm = String(date.minute).padStart(2,'0');
  ctx.fillText(hh + ':' + mm + ' local  \u00b7  Day ' + date.dayOfYear + ' of ' + date.daysPerYear, bx + 10, by + 83);
  ctx.restore();
}

function drawLocalYearDay(canvasW) {
  const cal = SYSTEM.calendar;
  const dark = isDark();
  const d = getLocalDateYearDay(t);
  const bgFill = dark ? 'rgba(20,18,30,0.88)' : 'rgba(240,238,255,0.93)';
  const border = dark ? 'rgba(160,102,204,0.55)' : 'rgba(120,70,180,0.45)';
  const clrHdr  = dark ? '#c8a0f0' : '#6030a0';
  const clrMain = dark ? '#e8e0ff' : '#1a1040';
  const clrSub  = dark ? '#9080b0' : '#7060a0';
  const bw = 220, bh = 90, bx = canvasW - bw - 12, by = 12;
  const fmt = n => Math.round(n * 100) / 100;
  ctx.save();
  ctx.beginPath();
  if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 8); else ctx.rect(bx, by, bw, bh);
  ctx.fillStyle = bgFill; ctx.fill();
  ctx.strokeStyle = border; ctx.lineWidth = 1; ctx.stroke();
  ctx.fillStyle = clrHdr;
  ctx.font = '500 10px system-ui,sans-serif';
  ctx.fillText((cal.name || 'LOCAL DATE').toUpperCase(), bx + 10, by + 16);
  ctx.fillStyle = clrMain;
  ctx.font = 'bold 18px system-ui,sans-serif';
  ctx.fillText('Year ' + d.year.toLocaleString(), bx + 10, by + 37);
  ctx.font = '500 13px system-ui,sans-serif';
  ctx.fillText('Day ' + d.day + ' of ' + fmt(d.dpy), bx + 10, by + 55);
  ctx.font = '13px system-ui,sans-serif';
  ctx.fillText(String(d.hour).padStart(2,'0') + ':' + String(d.minute).padStart(2,'0') + ' local (' + d.hpd + ' h day)', bx + 10, by + 71);
  ctx.fillStyle = clrSub;
  ctx.font = '10px system-ui,sans-serif';
  const e = SYSTEM.epoch;
  ctx.fillText('Y' + cal.localEpoch.year + ' day ' + cal.localEpoch.day + ' = Imperial ' + e.imperialYear + '.' + String(e.imperialDay).padStart(3,'0'), bx + 10, by + 83);
  ctx.restore();
}
