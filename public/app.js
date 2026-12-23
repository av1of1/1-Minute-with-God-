import { DEVOTIONALS } from './devotionals.js';
import { devotionalIndex } from './day.js';
import { spokenParts } from './speech.js';

const TEXT = {
  en: {
    app: '1 Minute with God',
    lead: 'One verse a day, what it means, and how to live it. It takes about a minute.',
    lang: 'Language', who: 'I am a', men: 'Man', women: 'Woman', time: 'Remind me every day at',
    start: 'Start', save: 'Save', saving: 'Saving…', settings: 'Settings', back: 'Back',
    meaning: 'What it means', live: 'Live it today', done: 'That’s your minute. Go live it.',
    source: 'Verse: World English Bible.',
    off: 'Daily reminders are off.', turnOn: 'Turn on reminders', stop: 'Stop daily reminders',
    on: 'Daily reminder:',
    blocked: 'Notifications are blocked for this app. To get your daily verse, allow them in your phone’s settings, then come back here.',
    unsupported: 'This browser can’t send notifications. Open this page in Chrome (Android) or Safari (iPhone) to get a daily reminder.',
    failed: 'We couldn’t save your reminder. Check your connection and try again.',
    installTitle: 'Add it to your Home Screen',
    install: 'iPhone only sends daily reminders from apps on your Home Screen. It takes a few seconds:',
    steps: ['Tap the Share button (a square with an arrow pointing up).', 'Choose “Add to Home Screen”, then “Add”.', 'Open 1 Minute from your Home Screen and pick your time.'],
    skip: 'Just read today’s verse', how: 'Show me how',
    listen: 'Listen', stopVoice: 'Stop', keep: 'Save', kept: 'Saved',
    yesterday: 'Yesterday’s verse', today: 'Today’s verse', favorites: 'Saved verses',
    noFavorites: 'Nothing saved yet. Tap “Save” on a verse you want to keep.',
  },
  es: {
    app: '1 minuto con Dios',
    lead: 'Un versículo al día, qué significa y cómo vivirlo. Toma cerca de un minuto.',
    lang: 'Idioma', who: 'Soy', men: 'Hombre', women: 'Mujer', time: 'Recuérdame cada día a las',
    start: 'Empezar', save: 'Guardar', saving: 'Guardando…', settings: 'Ajustes', back: 'Volver',
    meaning: 'Qué significa', live: 'Vívelo hoy', done: 'Ese fue tu minuto. Ahora, a vivirlo.',
    source: 'Versículo: Reina-Valera 1909.',
    off: 'Los recordatorios diarios están apagados.', turnOn: 'Activar recordatorios', stop: 'Detener los recordatorios',
    on: 'Recordatorio diario:',
    blocked: 'Las notificaciones están bloqueadas para esta aplicación. Para recibir tu versículo diario, permítelas en los ajustes de tu teléfono y vuelve aquí.',
    unsupported: 'Este navegador no puede enviar notificaciones. Abre esta página en Chrome (Android) o Safari (iPhone) para recibir un recordatorio diario.',
    failed: 'No pudimos guardar tu recordatorio. Revisa tu conexión e inténtalo de nuevo.',
    installTitle: 'Agrégala a tu pantalla de inicio',
    install: 'El iPhone solo envía recordatorios diarios de aplicaciones que están en la pantalla de inicio. Toma unos segundos:',
    steps: ['Toca el botón Compartir (un cuadrado con una flecha hacia arriba).', 'Elige “Agregar a inicio” y luego “Agregar”.', 'Abre 1 Minute desde tu pantalla de inicio y escoge tu hora.'],
    skip: 'Solo leer el versículo de hoy', how: 'Muéstrame cómo',
    listen: 'Escuchar', stopVoice: 'Detener', keep: 'Guardar', kept: 'Guardado',
    yesterday: 'Versículo de ayer', today: 'Versículo de hoy', favorites: 'Versículos guardados',
    noFavorites: 'Todavía no hay nada guardado. Toca “Guardar” en un versículo que quieras conservar.',
  },
};

const app = document.getElementById('app');
const isIOS = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const needsInstall = isIOS && !installed;
const canPush = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

const saved = (() => { try { return JSON.parse(localStorage.getItem('settings')); } catch { return null; } })();
const settings = {
  lang: navigator.language.toLowerCase().startsWith('es') ? 'es' : 'en',
  who: null, time: '07:00', reminders: false, ...saved,
};
const store = () => localStorage.setItem('settings', JSON.stringify(settings));
const t = () => TEXT[settings.lang];

// Small element builder: text always goes in as text, never as HTML.
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children.filter((c) => c != null));
  return node;
}
const link = (text, onclick) => el('button', { type: 'button', className: 'link', textContent: text, onclick });

function show(view, ...nodes) {
  stopVoice();
  document.documentElement.lang = settings.lang;
  document.title = t().app;
  app.dataset.view = view;
  app.replaceChildren(...nodes.filter(Boolean));
  scrollTo(0, 0);
}

// ---------- Reminders ----------

async function post(path, data) {
  const res = await fetch(path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) });
  if (!res.ok) throw new Error(`${path} ${res.status}`);
}

async function subscribe() {
  const reg = await navigator.serviceWorker.ready;
  let subscription = await reg.pushManager.getSubscription();
  if (!subscription) {
    const res = await fetch('/api/key');
    if (!res.ok) throw new Error(`key ${res.status}`);
    const { key } = await res.json();
    const bytes = Uint8Array.from(atob(key.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
    subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes });
  }
  await post('/api/subscribe', {
    subscription, lang: settings.lang, time: settings.time,
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
  });
}

// Must be called from a tap: phones only show the permission question then.
async function turnOn() {
  if (await Notification.requestPermission() !== 'granted') {
    settings.reminders = false;
    store();
    return;
  }
  await subscribe();
  settings.reminders = true;
  store();
}

async function turnOff() {
  const reg = await navigator.serviceWorker.ready;
  const subscription = await reg.pushManager.getSubscription();
  if (subscription) {
    await post('/api/unsubscribe', { endpoint: subscription.endpoint });
    await subscription.unsubscribe();
  }
  settings.reminders = false;
  store();
}

// Runs an action from a button, showing progress and any failure next to it.
async function run(button, status, action, done) {
  button.disabled = true;
  status.textContent = t().saving;
  try {
    await action();
    done();
  } catch (err) {
    console.error(err);
    button.disabled = false;
    status.textContent = t().failed;
  }
}

function reminderNotice() {
  const words = t();
  const box = (...c) => el('div', { className: 'notice' }, ...c);
  if (needsInstall) return box(el('p', { textContent: words.off }), link(words.how, installView));
  if (!canPush) return box(el('p', { textContent: words.unsupported }));
  if (Notification.permission === 'denied') return box(el('p', { textContent: words.blocked }));
  if (settings.reminders && Notification.permission === 'granted') return null;
  const status = el('p', { className: 'status', role: 'status' });
  const button = el('button', { type: 'button', className: 'main', textContent: words.turnOn });
  button.onclick = () => run(button, status, turnOn, todayView);
  return box(el('p', { textContent: words.off }), button, status);
}

// ---------- Listen ----------

let reading = null; // the Listen button in use, if any
function stopVoice() {
  if (!reading) return;
  reading.textContent = `▶\uFE0E ${t().listen}`;
  reading = null;
  speechSynthesis.cancel();
}

function listenButton(entry) {
  if (!('speechSynthesis' in window)) return null;
  const button = el('button', { type: 'button', className: 'action', textContent: `▶\uFE0E ${t().listen}` });
  button.onclick = () => {
    if (reading) return stopVoice();
    const { lang } = settings;
    const voices = speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith(lang));
    const voice = voices.find((v) => (lang === 'es' ? /es[-_](MX|US|419)/i : /en[-_]US/i).test(v.lang)) ?? voices[0];
    const parts = spokenParts(entry, settings.who, lang, t());
    reading = button;
    button.textContent = `■\uFE0E ${t().stopVoice}`;
    parts.forEach((text, i) => {
      const u = new SpeechSynthesisUtterance(text);
      u.lang = voice?.lang ?? (lang === 'es' ? 'es-MX' : 'en-US');
      if (voice) u.voice = voice;
      u.rate = 0.95;
      const finish = () => { if (reading === button) stopVoice(); };
      if (i === parts.length - 1) u.onend = finish;
      u.onerror = (e) => { if (e.error !== 'canceled' && e.error !== 'interrupted') finish(); };
      speechSynthesis.speak(u);
    });
  };
  return button;
}
addEventListener('pagehide', stopVoice);

// ---------- Saved verses ----------
// Kept on this phone only, as positions in the yearly list, newest first.

function favorites() {
  try {
    return JSON.parse(localStorage.getItem('favorites') ?? '[]').filter((i) => DEVOTIONALS[i]);
  } catch { return []; }
}

function saveButton(index) {
  const button = el('button', { type: 'button', className: 'action' });
  const draw = () => {
    const on = favorites().includes(index);
    button.textContent = on ? `♥\uFE0E ${t().kept}` : `♡\uFE0E ${t().keep}`;
    button.setAttribute('aria-pressed', on);
  };
  button.onclick = () => {
    const list = favorites();
    localStorage.setItem('favorites', JSON.stringify(list.includes(index) ? list.filter((i) => i !== index) : [index, ...list]));
    draw();
  };
  draw();
  return button;
}

// ---------- Screens ----------

const clock = (time) => new Date(`2027-01-01T${time}`).toLocaleTimeString(settings.lang, { hour: 'numeric', minute: '2-digit' });
const dateText = (date) => date.toLocaleDateString(settings.lang, { weekday: 'long', month: 'long', day: 'numeric' });
const indexOf = (date) => devotionalIndex(date.getMonth() + 1, date.getDate());

function entryNodes(index) {
  const words = t();
  const d = DEVOTIONALS[index][settings.lang];
  return [
    el('h1', { className: 'topic', textContent: d.topic }),
    el('blockquote', { className: d.verse.length > 150 ? 'long' : '', textContent: d.verse }),
    el('p', { className: 'ref', textContent: d.ref }),
    el('div', { className: 'actions' }, listenButton(d), saveButton(index)),
    el('section', {}, el('h2', { textContent: words.meaning }), el('p', { textContent: d.meaning })),
    el('section', { className: 'live' }, el('h2', { textContent: words.live }), el('p', { textContent: d[settings.who] })),
  ];
}

let shownDay;
function todayView() {
  const words = t();
  const now = new Date();
  shownDay = now.toDateString();
  const notice = reminderNotice();
  show('today',
    el('div', { className: 'top' }, el('span', { textContent: dateText(now) }), link(words.settings, settingsView)),
    el('div', { className: 'minute', ariaHidden: 'true' }, el('i')),
    ...entryNodes(indexOf(now)),
    el('nav', { className: 'more' }, link(words.yesterday, yesterdayView), link(words.favorites, favoritesView)),
    notice,
    el('footer', {}, el('p', { textContent: words.done }), notice ? null : el('p', { textContent: `${words.on} ${clock(settings.time)}` }), el('p', { textContent: words.source })),
  );
}

function yesterdayView() {
  const words = t();
  const now = new Date();
  shownDay = now.toDateString();
  const date = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1, 12);
  show('yesterday',
    el('div', { className: 'top gap' }, el('span', { textContent: dateText(date) }), link(words.today, todayView)),
    ...entryNodes(indexOf(date)),
    el('footer', {}, el('p', { textContent: words.source })));
}

function favoritesView() {
  const words = t();
  const list = favorites();
  show('favorites',
    el('div', { className: 'top' }, link(words.back, todayView)),
    el('h1', { textContent: words.favorites }),
    list.length
      ? el('ul', { className: 'list' }, ...list.map((index) => {
        const d = DEVOTIONALS[index][settings.lang];
        return el('li', {}, el('button', { type: 'button', onclick: () => favoriteView(index) },
          el('strong', { textContent: d.ref }), el('span', { textContent: d.verse })));
      }))
      : el('p', { className: 'lead', textContent: words.noFavorites }));
}

function favoriteView(index) {
  show('favorite',
    el('div', { className: 'top gap' }, link(t().back, favoritesView)),
    ...entryNodes(index),
    el('footer', {}, el('p', { textContent: t().source })));
}

function choice(name, legend, options, onchange) {
  return el('fieldset', {}, el('legend', { textContent: legend }),
    el('div', { className: 'pick' }, ...options.map(([value, text]) => el('label', {},
      el('input', { type: 'radio', name, value, required: true, checked: settings[name] === value, onchange: () => onchange(value) }),
      el('span', { textContent: text })))));
}

const languageChoice = (redraw) => choice('lang', t().lang, [['en', 'English'], ['es', 'Español']], (v) => {
  settings.lang = v;
  redraw();
  app.querySelector(`input[value=${v}]`).focus();
});

function settingsView() {
  const words = t();
  const first = !saved && !localStorage.getItem('settings');
  const draft = settingsView.draft ??= { ...settings };
  const status = el('p', { className: 'status', role: 'status' });
  const button = el('button', { className: 'main', textContent: first ? words.start : words.save });
  const finish = () => { settingsView.draft = null; todayView(); };
  const time = el('input', { type: 'time', id: 'time', required: true, value: settings.time, oninput: (e) => { settings.time = e.target.value; } });

  const form = el('form', {
    onsubmit: (e) => {
      e.preventDefault();
      run(button, status, async () => {
        store();
        // If this fails, the verse screen still offers to turn reminders on.
        if (first && canPush && !needsInstall) await turnOn().catch(console.error);
        else if (settings.reminders && canPush && Notification.permission === 'granted') await subscribe();
      }, finish);
    },
  },
  languageChoice(settingsView),
  choice('who', words.who, [['men', words.men], ['women', words.women]], (v) => { settings.who = v; }),
  needsInstall ? null : el('fieldset', {}, el('label', { className: 'label', htmlFor: 'time', textContent: words.time }), time),
  button, status);

  const stop = !first && settings.reminders && canPush
    ? link(words.stop, (e) => run(e.target, status, turnOff, finish)) : null;

  show('settings',
    first ? null : el('div', { className: 'top' }, link(words.back, () => { Object.assign(settings, draft); finish(); })),
    el('h1', { textContent: first ? words.app : words.settings }),
    first ? el('p', { className: 'lead', textContent: words.lead }) : null,
    form, stop);
}

function installView() {
  const words = t();
  show('install',
    el('h1', { textContent: settings.who ? words.installTitle : words.app }),
    settings.who ? null : el('p', { className: 'lead', textContent: words.lead }),
    languageChoice(installView),
    el('section', {}, settings.who ? null : el('h2', { textContent: words.installTitle }), el('p', { textContent: words.install }),
      el('ol', { className: 'steps' }, ...words.steps.map((s) => el('li', { textContent: s })))),
    link(words.skip, () => (settings.who ? todayView() : settingsView())));
}

// ---------- Start ----------

if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(console.error);

if (saved?.who) todayView();
else if (needsInstall) installView();
else settingsView();

// Keep the reminder registered, and follow the phone to a new time zone.
if (saved?.reminders && canPush && Notification.permission === 'granted') subscribe().catch(console.error);

// Phones keep apps open for days: show the new verse when the date has changed.
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && ['today', 'yesterday'].includes(app.dataset.view) && shownDay !== new Date().toDateString()) todayView();
});
