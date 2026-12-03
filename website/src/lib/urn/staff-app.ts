/**
 * Staff URN area: sign-in gate (magic link + TOTP), applications, EA entry view, athletes,
 * settings, staff access and audit. All data comes from AAL2-checked RPCs; nothing is cached.
 * DOM is built with textContent only, never innerHTML with data.
 */
import * as auth from './staff-client';

// ---------------------------------------------------------------- helpers
type Child = Node | string | number | null | undefined | false;
type Attrs = Record<string, any>;
function h<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs | null = null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (attrs) for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
    else if (k === 'class') el.className = v;
    else if (k in el && typeof v !== 'string') (el as any)[k] = v;
    else el.setAttribute(k, v === true ? '' : String(v));
  }
  for (const c of children.flat()) if (c !== null && c !== undefined && c !== false) el.append(c instanceof Node ? c : String(c));
  return el;
}
const C = {
  h1: 'font-heading text-[clamp(1.6rem,3vw,2.2rem)] font-500 leading-[1.1] text-[var(--color-track-blue)] focus:outline-none',
  h2: 'font-heading text-xl font-500 text-[var(--color-track-blue)]',
  h3: 'font-heading text-base font-500 text-[var(--color-track-blue)]',
  input: 'w-full border-2 border-[var(--color-grey-300)] bg-white px-3 py-2 font-body text-sm text-[var(--color-grey-900)] focus:border-[var(--color-track-blue)] focus:outline-none',
  label: 'block font-body text-xs font-semibold uppercase tracking-[0.05em] text-[var(--color-grey-700)]',
  btn: 'inline-flex min-h-10 items-center justify-center gap-2 bg-[var(--color-track-orange)] px-4 py-2 font-body text-sm font-semibold text-white hover:bg-[var(--color-accent-dark)] active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-track-blue)]',
  btn2: 'inline-flex min-h-10 items-center justify-center gap-2 border-2 border-[var(--color-track-blue)] bg-white px-4 py-2 font-body text-sm font-semibold text-[var(--color-track-blue)] hover:bg-[var(--color-track-blue)] hover:text-white active:scale-[0.98] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-track-orange)]',
  btnDanger: 'inline-flex min-h-10 items-center justify-center border-2 border-[var(--color-error)] bg-white px-4 py-2 font-body text-sm font-semibold text-[var(--color-error)] hover:bg-[var(--color-error)] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--color-track-orange)]',
  link: 'font-semibold text-[var(--color-track-blue)] underline decoration-[var(--color-track-orange)] decoration-2 underline-offset-4',
  card: 'border border-[var(--color-grey-300)] bg-white p-5',
  muted: 'font-body text-sm text-[var(--color-grey-500)]',
  body: 'font-body text-sm leading-[1.6] text-[var(--color-grey-700)]',
  th: 'border-b-2 border-[var(--color-grey-300)] px-3 py-2 text-left font-body text-xs font-semibold uppercase tracking-[0.05em] text-[var(--color-grey-700)]',
  td: 'border-b border-[var(--color-grey-300)] px-3 py-2.5 align-top font-body text-sm text-[var(--color-grey-900)]',
  chip: 'inline-block px-2 py-0.5 font-body text-xs font-semibold',
};

const STATUS: Record<string, string> = {
  new: 'New', awaiting_information: 'Awaiting information', ready_to_register: 'Ready to register', submitted_to_ea: 'Submitted to EA',
  urn_issued: 'URN issued', completed: 'Completed', withdrawn: 'Withdrawn',
};
const STATUS_ORDER = ['new', 'awaiting_information', 'ready_to_register', 'submitted_to_ea', 'urn_issued', 'completed', 'withdrawn'];
const STATUS_COLOUR: Record<string, string> = {
  new: 'bg-[var(--color-track-orange)] text-white', awaiting_information: 'bg-[var(--color-track-gold)] text-[var(--color-grey-900)]',
  ready_to_register: 'bg-[var(--color-track-blue)] text-white', submitted_to_ea: 'bg-[var(--color-track-navy)] text-white',
  urn_issued: 'bg-[var(--color-success)] text-white', completed: 'bg-[var(--color-grey-100)] text-[var(--color-grey-700)] border border-[var(--color-grey-300)]',
  withdrawn: 'bg-[var(--color-grey-100)] text-[var(--color-grey-500)] border border-[var(--color-grey-300)] line-through',
};
const FLAGS: Record<string, [string, string]> = {
  possible_duplicate: ['Possible duplicate', 'Matches another application or athlete on name and date of birth, URN, or email and date of birth. Check before registering.'],
  change_of_club: ['Change of club', 'First-claim member of another club. They must start a Change of Club in myAthletics before Track Academy can add them.'],
  second_claim: ['Second claim', 'Wants Track Academy as second claim. Enter name and DOB exactly as EA holds them.'],
  renewal: ['Renewal', 'Already has a URN. Reuse it; do not create a new registration.'],
  urn_unsure: ['URN not sure', 'Applicant was not sure if they have a URN. Search myAthletics before adding.'],
};
const FUNDING: Record<string, string> = { pending: 'Pending decision', family: 'Family pays', club_funded: 'Club-funded', subsidised: 'Subsidised' };
const SUBMITTED_BY: Record<string, string> = { guardian: 'Parent or guardian', young_athlete: 'Athlete (16–17)', adult_athlete: 'Athlete (18+)' };

const money = (p: number | null | undefined) => (p == null ? '—' : `£${(p / 100).toFixed(2)}`);
const dmy = (iso?: string | null) => { if (!iso) return ''; const [y, m, d] = iso.slice(0, 10).split('-'); return `${d}/${m}/${y}`; };
const when = (iso?: string | null) => (iso ? new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '');
/** +447700900123 → 07700 900123 (how people and myAthletics write UK numbers). */
const ukPhone = (p?: string | null) => {
  if (!p) return '';
  if (!p.startsWith('+44')) return p;
  const n = `0${p.slice(3)}`;
  return /^07/.test(n) || n.length === 11 ? `${n.slice(0, 5)} ${n.slice(5)}` : n;
};
const statusChip =(s: string) => h('span', { class: `${C.chip} ${STATUS_COLOUR[s] ?? ''}` }, STATUS[s] ?? s);
const flagChip = (f: string) => h('span', { class: `${C.chip} border border-[var(--color-error)] text-[var(--color-error)]`, title: FLAGS[f]?.[1] ?? '' }, FLAGS[f]?.[0] ?? f.replace(/_/g, ' '));
const ageLabel = (a?: string | null) => (a === 'SENIOR' ? 'Senior' : a ?? '—');

// ---------------------------------------------------------------- shell
let root: HTMLElement;
let me: { email: string; role: 'admin' | 'processor' } | null = null;
let lookups: { membership_types: { id: string; name: string; cost_pence: number; includes_ea_fee: boolean }[]; roles: string[]; staff: string[]; age_categories: string[] } | null = null;
const isAdmin = () => me?.role === 'admin';

function toast(msg: string, kind: 'ok' | 'error' = 'ok') {
  const region = document.getElementById('staff-toast')!;
  const el = h('div', { class: `pointer-events-auto mb-2 px-4 py-3 font-body text-sm font-semibold shadow-lg ${kind === 'ok' ? 'bg-[var(--color-track-navy)] text-white' : 'bg-[var(--color-error)] text-white'}` }, msg);
  region.append(el);
  setTimeout(() => el.remove(), kind === 'ok' ? 3500 : 7000);
}

function friendly(e: unknown) {
  const err = e as auth.RpcError;
  const m = String(err?.message ?? e);
  if (err?.status === 401 || /JWT|Signed out/i.test(m)) return 'Your session has ended. Please sign in again.';
  const map: Record<string, string> = {
    'application is not ready': 'Not ready yet: set membership type, roles, date of election and a funding decision (approved if club-funded or subsidised), and resolve any possible duplicate.',
    'invalid or duplicate URN': 'That URN is not valid (6–12 digits) or already belongs to another athlete.',
    'URN access denied': "You don't have permission to do that.",
    'URN access requires MFA': 'Please complete the authenticator code step again.',
    'note required': 'Add a note saying what information is needed.',
    'withdrawal reason required': 'Add a reason for withdrawing.',
    'rollback note required': 'Add a note explaining why it is going back a step.',
    'past fees are read-only': 'Fees that have already started cannot be changed. Add a new row from a future date.',
  };
  return map[m] ?? m;
}

async function guarded<T>(fn: () => Promise<T>, okMsg?: string): Promise<T | undefined> {
  try { const r = await fn(); if (okMsg) toast(okMsg); return r; }
  catch (e) {
    const err = e as auth.RpcError;
    if (err?.status === 401 || /URN access requires MFA/.test(String(err?.message))) { await auth.signOut(); boot(); }
    toast(friendly(e), 'error');
    return undefined;
  }
}

function dialog(opts: { title: string; body?: string; field?: { label: string; multiline?: boolean; placeholder?: string; pattern?: string; minLength?: number; options?: [string, string][] }; confirm: string; danger?: boolean }): Promise<string | null> {
  return new Promise((resolve) => {
    let control: HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement | null = null;
    if (opts.field?.options) control = h('select', { class: C.input, id: 'dlg-field' }, opts.field.options.map(([v, l]) => h('option', { value: v }, l)));
    else if (opts.field) control = opts.field.multiline
      ? h('textarea', { class: `${C.input} min-h-24`, id: 'dlg-field', placeholder: opts.field.placeholder ?? '', maxlength: '1000' })
      : h('input', { class: C.input, id: 'dlg-field', placeholder: opts.field.placeholder ?? '', inputmode: opts.field.pattern ? 'numeric' : undefined });
    const err = h('p', { class: 'mt-2 font-body text-sm font-semibold text-[var(--color-error)]', hidden: true });
    const dlg = h('dialog', { class: 'w-[min(32rem,calc(100vw-2rem))] border-0 p-0 shadow-2xl backdrop:bg-[rgba(17,29,136,0.35)]', 'aria-labelledby': 'dlg-title' },
      h('form', { method: 'dialog', class: 'space-y-4 p-6' },
        h('h2', { id: 'dlg-title', class: C.h2 }, opts.title),
        opts.body ? h('p', { class: C.body }, opts.body) : null,
        control ? h('div', null, h('label', { for: 'dlg-field', class: C.label }, opts.field!.label), h('div', { class: 'mt-1' }, control), err) : null,
        h('div', { class: 'flex justify-end gap-3 pt-2' },
          h('button', { type: 'button', class: C.btn2, onclick: () => { dlg.close(); resolve(null); } }, 'Cancel'),
          h('button', { type: 'submit', class: opts.danger ? C.btnDanger : C.btn, value: 'ok' }, opts.confirm))));
    dlg.querySelector('form')!.addEventListener('submit', (e) => {
      const v = control ? control.value.trim() : 'ok';
      if (control && opts.field) {
        if ((opts.field.minLength ?? 0) > v.length) { e.preventDefault(); err.textContent = `Enter at least ${opts.field.minLength} characters.`; err.hidden = false; return; }
        if (opts.field.pattern && !new RegExp(opts.field.pattern).test(v)) { e.preventDefault(); err.textContent = 'Check the format.'; err.hidden = false; return; }
      }
      resolve(v);
    });
    dlg.addEventListener('cancel', () => resolve(null));
    dlg.addEventListener('close', () => dlg.remove());
    document.body.append(dlg);
    dlg.showModal();
    (control ?? dlg.querySelector<HTMLButtonElement>('button[type=submit]'))?.focus();
  });
}

function setView(...nodes: Node[]) {
  root.replaceChildren(...nodes);
  root.querySelector<HTMLElement>('h1')?.focus();
}

// ---------------------------------------------------------------- idle timeout (warn 25 min, sign out 30)
let idleWarn: number | undefined, idleOut: number | undefined;
function resetIdle() {
  clearTimeout(idleWarn); clearTimeout(idleOut);
  document.getElementById('staff-idle')?.setAttribute('hidden', '');
  if (!me) return;
  idleWarn = window.setTimeout(() => document.getElementById('staff-idle')?.removeAttribute('hidden'), 25 * 60_000);
  idleOut = window.setTimeout(async () => { await auth.signOut(); me = null; boot('You were signed out after 30 minutes without activity.'); }, 30 * 60_000);
}

// ---------------------------------------------------------------- gate
function gateCard(...children: Child[]) {
  return h('div', { class: 'mx-auto max-w-md border-t-4 border-[var(--color-track-blue)] bg-white p-8 shadow-[0_12px_35px_rgba(17,29,136,0.08)]' }, ...children);
}

function viewSignIn(message?: string) {
  const emailInput = h('input', { id: 'signin-email', type: 'email', class: C.input, autocomplete: 'email', required: true, spellcheck: 'false' });
  const status = h('p', { class: `mt-3 ${C.body}`, role: 'status' }, message ?? '');
  const btn = h('button', { type: 'submit', class: `${C.btn} w-full` }, 'Email me a sign-in link');
  const form = h('form', {
    class: 'mt-6 space-y-3', onsubmit: async (e: Event) => {
      e.preventDefault();
      const email = emailInput.value.trim().toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { status.textContent = 'Enter your work email address.'; return; }
      btn.disabled = true; status.textContent = 'Sending…';
      try {
        await auth.sendLink(email, `${location.origin}/staff/urn/`);
        setView(gateCard(h('h1', { tabindex: '-1', class: C.h1 }, 'Check your email'),
          h('p', { class: `mt-4 ${C.body}` }, `If ${email} has staff access, a sign-in link is on its way. Open it on this device. It expires in 1 hour.`),
          h('button', { type: 'button', class: `mt-6 ${C.btn2}`, onclick: () => viewSignIn() }, 'Use a different email')));
      } catch (err) {
        btn.disabled = false;
        const m = String((err as Error).message);
        status.textContent = /signups not allowed|not found|Signups/i.test(m)
          ? "That email doesn't have a staff account. Ask a URN admin to add you."
          : /rate|seconds/i.test(m) ? 'Please wait a minute before requesting another link.' : `Couldn't send the link: ${m}`;
      }
    },
  }, h('label', { for: 'signin-email', class: C.label }, 'Work email'), emailInput, btn, status);
  setView(gateCard(
    h('h1', { tabindex: '-1', class: C.h1 }, 'URN registrations'),
    h('p', { class: `mt-3 ${C.body}` }, 'Staff sign-in. You will also need the authenticator app on your phone.'),
    form));
}

async function viewEnrol(s: auth.Session) {
  setView(gateCard(h('h1', { tabindex: '-1', class: C.h1 }, 'Set up your authenticator'), h('p', { class: `mt-3 ${C.body}` }, 'Loading…')));
  let f: { id: string; qr: string; secret: string };
  try { f = await auth.enrol(s); } catch (e) { setView(gateCard(h('h1', { tabindex: '-1', class: C.h1 }, 'Something went wrong'), h('p', { class: `mt-3 ${C.body}` }, String((e as Error).message)), h('button', { class: `mt-4 ${C.btn2}`, onclick: () => boot() }, 'Try again'))); return; }
  const code = h('input', { id: 'totp-code', class: `${C.input} max-w-[10rem] text-center text-lg tracking-[0.3em]`, inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6' });
  const status = h('p', { class: `mt-2 ${C.body}`, role: 'status' });
  const keyBox = h('details', { class: C.body }, h('summary', { class: 'cursor-pointer font-semibold' }, "Can't scan? Enter this key instead"), h('code', { class: 'mt-2 block break-all bg-[var(--color-grey-100)] p-2 text-xs' }, f.secret)) as HTMLDetailsElement;
  const qr = h('img', { src: f.qr, alt: 'QR code for your authenticator app', class: 'mx-auto my-5 h-48 w-48 border border-[var(--color-grey-300)] bg-white p-2' }) as HTMLImageElement;
  // If the QR image can't be shown, hide the empty box and open the typed-key option instead.
  qr.addEventListener('error', () => { qr.hidden = true; keyBox.open = true; });
  setView(gateCard(
    h('h1', { tabindex: '-1', class: C.h1 }, 'Set up your authenticator'),
    h('p', { class: `mt-3 ${C.body}` }, 'URN records include children\'s details, so every sign-in needs a code from an authenticator app on your own phone (for example Google Authenticator, Microsoft Authenticator or 1Password). You only do this once.'),
    h('ol', { class: `mt-4 list-decimal space-y-2 pl-5 ${C.body}` }, h('li', null, 'Open the app and add a new account.'), h('li', null, 'Scan this QR code.'), h('li', null, 'Type the 6-digit code it shows.')),
    qr,
    keyBox,
    h('form', { class: 'mt-5', onsubmit: async (e: Event) => {
      e.preventDefault();
      if (!/^\d{6}$/.test(code.value.trim())) { status.textContent = 'Enter the 6-digit code.'; return; }
      status.textContent = 'Checking…';
      try { await auth.verify(s, f.id, code.value.trim()); boot(); } catch (err) { if (codeError(err, status, "That code didn't work. Codes change every 30 seconds; try the current one.")) code.select(); }
    } }, h('label', { for: 'totp-code', class: C.label }, '6-digit code'), h('div', { class: 'mt-1 flex gap-3' }, code, h('button', { type: 'submit', class: C.btn }, 'Verify')), status)));
}

/** Explains a failed code check. Returns false when the page has moved on (sign-in expired). */
function codeError(err: unknown, status: HTMLElement, wrongCode: string): boolean {
  if (err instanceof auth.SessionExpired) { boot('Your sign-in link has expired. Enter your email to get a new one.'); return false; }
  status.textContent = err instanceof auth.WrongCode ? wrongCode : `We couldn't check the code: ${(err as Error).message}. Try again, or sign out and request a new link.`;
  return true;
}

function viewChallenge(s: auth.Session, factorId: string) {
  const code = h('input', { id: 'totp-code', class: `${C.input} max-w-[10rem] text-center text-lg tracking-[0.3em]`, inputmode: 'numeric', autocomplete: 'one-time-code', maxlength: '6' });
  const status = h('p', { class: `mt-2 ${C.body}`, role: 'status' });
  setView(gateCard(
    h('h1', { tabindex: '-1', class: C.h1 }, 'Enter your code'),
    h('p', { class: `mt-3 ${C.body}` }, 'Open your authenticator app and enter the 6-digit code for Track Academy.'),
    h('form', { class: 'mt-5', onsubmit: async (e: Event) => {
      e.preventDefault();
      if (!/^\d{6}$/.test(code.value.trim())) { status.textContent = 'Enter the 6-digit code.'; return; }
      status.textContent = 'Checking…';
      try { await auth.verify(s, factorId, code.value.trim()); boot(); } catch (err) { if (codeError(err, status, "That code didn't work. Try the current one.")) { code.value = ''; code.focus(); } }
    } }, h('label', { for: 'totp-code', class: C.label }, '6-digit code'), h('div', { class: 'mt-1 flex gap-3' }, code, h('button', { type: 'submit', class: C.btn }, 'Verify')), status),
    h('p', { class: `mt-6 ${C.muted}` }, 'Lost your phone? Ask a URN admin or Calvin to reset your authenticator.'),
    h('button', { class: `mt-3 ${C.link} font-body text-sm`, onclick: async () => { await auth.signOut(); boot(); } }, 'Sign out')));
  code.focus();
}

// ---------------------------------------------------------------- nav
function renderNav() {
  const nav = document.getElementById('staff-nav')!;
  const route = location.hash || '#/';
  const items: [string, string, boolean][] = [
    ['#/', 'Applications', true], ['#/athletes', 'Athletes', true], ['#/settings', 'Settings', isAdmin()], ['#/access', 'Staff access', isAdmin()], ['#/audit', 'Audit log', isAdmin()],
  ];
  nav.replaceChildren(
    h('div', { class: 'flex flex-wrap items-center gap-1' }, items.filter((i) => i[2]).map(([href, label]) => {
      const active = href === '#/' ? (route === '#/' || route.startsWith('#/a/')) : route.startsWith(href);
      return h('a', { href, class: `px-3 py-2 font-body text-sm font-semibold ${active ? 'bg-white text-[var(--color-track-blue)]' : 'text-white hover:bg-white/10'}`, 'aria-current': active ? 'page' : undefined }, label);
    })),
    h('div', { class: 'flex items-center gap-3' },
      h('span', { class: 'hidden font-body text-xs text-white/80 sm:inline' }, `${me?.email} · ${me?.role === 'admin' ? 'Admin' : 'Processor'}`),
      h('button', { class: 'border border-white/50 px-3 py-1.5 font-body text-xs font-semibold text-white hover:bg-white hover:text-[var(--color-track-blue)]', onclick: async () => { await auth.signOut(); me = null; boot('You have signed out.'); } }, 'Sign out')));
  nav.hidden = false;
}

// ---------------------------------------------------------------- list
const listState: { status: string | null; search: string; page: number; filters: Record<string, string>; selected: Set<string> } = { status: 'new', search: '', page: 1, filters: {}, selected: new Set() };

async function viewList() {
  const filters: Record<string, string> = { ...listState.filters };
  if (listState.status) filters.status = listState.status;
  const data = await guarded(() => auth.call<{ rows: any[]; counts: Record<string, number> }>('urn_list', { filters, search: listState.search, page: listState.page }));
  if (!data) return;
  const counts = data.counts ?? {};
  const total = Object.values(counts).reduce((a, b) => a + b, 0);

  const tabs = h('div', { class: 'flex flex-wrap gap-1 border-b-2 border-[var(--color-grey-300)]', role: 'tablist' },
    [...STATUS_ORDER.map((s) => [s, STATUS[s], counts[s] ?? 0] as [string | null, string, number]), [null, 'All', total] as [string | null, string, number]].map(([s, label, n]) => {
      const active = listState.status === s;
      return h('button', {
        role: 'tab', 'aria-selected': active ? 'true' : 'false',
        class: `-mb-[2px] border-b-2 px-3 py-2 font-body text-sm font-semibold ${active ? 'border-[var(--color-track-orange)] text-[var(--color-track-blue)]' : 'border-transparent text-[var(--color-grey-500)] hover:text-[var(--color-track-blue)]'}`,
        onclick: () => { listState.status = s; listState.page = 1; listState.selected.clear(); viewList(); },
      }, label, ' ', h('span', { class: 'ml-1 bg-[var(--color-grey-100)] px-1.5 text-xs' }, n));
    }));

  const search = h('input', { type: 'search', class: C.input, placeholder: 'Name, reference, postcode or URN', value: listState.search, 'aria-label': 'Search applications', maxlength: '120' });
  const sel = (key: string, label: string, opts: [string, string][]) => h('label', { class: 'block' }, h('span', { class: C.label }, label),
    h('select', { class: `${C.input} mt-1`, onchange: (e: Event) => { const v = (e.target as HTMLSelectElement).value; if (v) listState.filters[key] = v; else delete listState.filters[key]; listState.page = 1; viewList(); } },
      h('option', { value: '' }, 'Any'), opts.map(([v, l]) => h('option', { value: v, selected: listState.filters[key] === v }, l))));
  const filterBar = h('form', { class: 'grid gap-3 md:grid-cols-[2fr_1fr_1fr_1fr_1fr] md:items-end', onsubmit: (e: Event) => { e.preventDefault(); listState.search = search.value.trim(); listState.page = 1; viewList(); } },
    h('label', { class: 'block' }, h('span', { class: C.label }, 'Search'), h('div', { class: 'mt-1 flex gap-2' }, search, h('button', { class: C.btn2, type: 'submit' }, 'Search'))),
    sel('age_category', 'Age group', (lookups?.age_categories ?? []).map((a) => [a, ageLabel(a)])),
    sel('flag', 'Flag', Object.entries(FLAGS).map(([k, [l]]) => [k, l])),
    sel('funding', 'Funding', Object.entries(FUNDING)),
    sel('assignee', 'Assigned to', (lookups?.staff ?? []).map((s) => [s, s])));

  const rows = data.rows;
  const allBox = h('input', { type: 'checkbox', 'aria-label': 'Select all on this page', class: 'h-4 w-4', checked: rows.length > 0 && rows.every((r) => listState.selected.has(r.id)),
    onchange: (e: Event) => { const on = (e.target as HTMLInputElement).checked; rows.forEach((r) => on ? listState.selected.add(r.id) : listState.selected.delete(r.id)); viewList(); } });
  const table = rows.length ? h('div', { class: 'overflow-x-auto' }, h('table', { class: 'w-full border-collapse bg-white' },
    h('thead', null, h('tr', null, isAdmin() ? h('th', { class: C.th }, allBox) : null, ...['Reference', 'Athlete', 'Age group', 'Status', 'Flags', 'Funding', 'Assigned', 'Waiting'].map((t) => h('th', { class: C.th, scope: 'col' }, t)))),
    h('tbody', null, rows.map((r) => h('tr', { class: 'cursor-pointer hover:bg-[var(--color-grey-50)]', onclick: (e: Event) => { if ((e.target as HTMLElement).closest('input,a')) return; location.hash = `#/a/${r.id}`; } },
      isAdmin() ? h('td', { class: C.td }, h('input', { type: 'checkbox', class: 'h-4 w-4', 'aria-label': `Select ${r.reference}`, checked: listState.selected.has(r.id), onchange: (e: Event) => { (e.target as HTMLInputElement).checked ? listState.selected.add(r.id) : listState.selected.delete(r.id); exportBtn.textContent = `Download CSV (${listState.selected.size})`; exportBtn.disabled = !listState.selected.size; } })) : null,
      h('td', { class: C.td }, h('a', { href: `#/a/${r.id}`, class: C.link }, r.reference)),
      h('td', { class: C.td }, [r.first_name, r.last_name].filter(Boolean).join(' ') || '—'),
      h('td', { class: C.td }, ageLabel(r.age_category)),
      h('td', { class: C.td }, statusChip(r.status)),
      h('td', { class: C.td }, h('div', { class: 'flex flex-wrap gap-1' }, (r.flags ?? []).map(flagChip))),
      h('td', { class: C.td }, FUNDING[r.funding] ?? r.funding ?? '—'),
      h('td', { class: C.td }, r.assignee ? r.assignee.split('@')[0] : '—'),
      h('td', { class: C.td }, h('span', { class: r.days_in_status > 7 && !['completed', 'withdrawn'].includes(r.status) ? 'font-semibold text-[var(--color-error)]' : '' }, `${r.days_in_status} day${r.days_in_status === 1 ? '' : 's'}`))))))) :
    h('div', { class: 'border-2 border-dashed border-[var(--color-grey-300)] px-6 py-12 text-center' }, h('p', { class: C.body }, listState.search || Object.keys(listState.filters).length ? 'No applications match.' : `No applications ${listState.status ? `in ${STATUS[listState.status]}` : 'yet'}.`));

  const exportBtn = h('button', { class: C.btn2, disabled: !listState.selected.size, onclick: () => exportCsv([...listState.selected]) }, `Download CSV (${listState.selected.size})`);
  const pager = h('div', { class: 'flex items-center justify-between gap-3' },
    h('div', { class: 'flex gap-2' },
      h('button', { class: C.btn2, disabled: listState.page === 1, onclick: () => { listState.page--; viewList(); } }, 'Previous'),
      h('button', { class: C.btn2, disabled: rows.length < 25, onclick: () => { listState.page++; viewList(); } }, 'Next'),
      h('span', { class: `${C.muted} self-center` }, `Page ${listState.page}`)),
    isAdmin() ? exportBtn : null);

  setView(h('div', { class: 'space-y-5' },
    h('div', { class: 'flex flex-wrap items-end justify-between gap-3' }, h('h1', { tabindex: '-1', class: C.h1 }, 'Applications'), h('p', { class: C.muted }, 'Oldest waiting first. Personal details only appear inside an application.')),
    tabs, filterBar, table, pager));
}

function csvCell(v: unknown) {
  let s = Array.isArray(v) ? v.join('; ') : v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`; // spreadsheet formula injection
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
async function exportCsv(ids: string[]) {
  if (!ids.length) return;
  if (ids.length > 100) { toast('Select up to 100 rows per export.', 'error'); return; }
  const ok = await dialog({ title: 'Download CSV', body: `This downloads personal details for ${ids.length} application${ids.length === 1 ? '' : 's'} to this device. The export is recorded in the audit log. Delete the file once you've finished with it.`, confirm: 'Download' });
  if (!ok) return;
  const rows = await guarded(() => auth.call<Record<string, unknown>[]>('urn_export', { ids }));
  if (!rows?.length) return;
  // myAthletics Add Member order (the database returns keys alphabetically).
  const order: [string, string][] = [['reference', 'Reference'], ['title', 'Title'], ['first_name', 'First name'], ['last_name', 'Last name'], ['date_of_birth', 'Date of birth'],
    ['sex_at_birth', 'Sex at birth'], ['house', 'House number/name'], ['postcode', 'Postcode'], ['address_line1', 'Address line 1'], ['address_line2', 'Address line 2'],
    ['address_line3', 'Address line 3'], ['town', 'Town'], ['phone', 'Telephone'], ['email', 'Email'], ['athletic_status', 'Athletic status'],
    ['membership_cost_pence', 'Membership cost'], ['request_payment', 'Request payment'], ['roles', 'Roles'], ['date_of_election', 'Date of election'],
    ['guardian_name', 'Parent/guardian name'], ['guardian_relationship', 'Relationship'], ['guardian_phone', 'Parent/guardian telephone'], ['guardian_email', 'Parent/guardian email'], ['issued_urn', 'URN']];
  const cols = [...order.map(([k]) => k), ...Object.keys(rows[0]).filter((k) => !order.some(([o]) => o === k))];
  const header = cols.map((c) => csvCell(order.find(([k]) => k === c)?.[1] ?? c)).join(',');
  const csv = [header, ...rows.map((r) => cols.map((c) => csvCell(c.endsWith('phone') ? ukPhone(r[c] as string) : c === 'date_of_birth' || c === 'date_of_election' ? dmy(r[c] as string) : c === 'membership_cost_pence' ? (r[c] == null ? '' : (Number(r[c]) / 100).toFixed(2)) : r[c])).join(','))].join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
  const a = h('a', { href: url, download: `urn-export-${new Date().toISOString().slice(0, 10)}.csv` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast(`Exported ${rows.length} row${rows.length === 1 ? '' : 's'}.`);
}

// ---------------------------------------------------------------- detail
const copiedThisView = new Set<string>();
async function viewDetail(id: string) {
  const data = await guarded(() => auth.call<{ application: any; notes: any[]; history: any[] }>('urn_get', { id }));
  if (!data) { location.hash = '#/'; return; }
  renderDetail(data);
}

function copyRow(appId: string, label: string, value: string | null | undefined, opts: { sensitive?: boolean } = {}) {
  const v = value ?? '';
  const btn = h('button', {
    type: 'button', class: 'shrink-0 border border-[var(--color-grey-300)] px-2 py-1 font-body text-xs font-semibold text-[var(--color-track-blue)] hover:border-[var(--color-track-blue)] disabled:opacity-40',
    disabled: !v, 'aria-label': `Copy ${label}`,
    onclick: async () => {
      try { await navigator.clipboard.writeText(v); } catch { toast('Copy failed. Select the text instead.', 'error'); return; }
      btn.textContent = 'Copied ✓';
      setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
      if (!copiedThisView.has(appId)) { copiedThisView.add(appId); auth.call('urn_log_copy', { id: appId }).catch(() => {}); }
    },
  }, 'Copy');
  return h('div', { class: 'flex items-center justify-between gap-3 border-b border-[var(--color-grey-300)] py-2 last:border-0' },
    h('div', { class: 'min-w-0' }, h('div', { class: 'font-body text-xs font-semibold uppercase tracking-[0.05em] text-[var(--color-grey-500)]' }, label, opts.sensitive ? ' · confidential' : ''),
      h('div', { class: 'break-words font-body text-base text-[var(--color-grey-900)]' }, v || '—')),
    btn);
}

function renderDetail({ application: a, notes, history }: { application: any; notes: any[]; history: any[] }) {
  const open = !['completed', 'withdrawn'].includes(a.status);
  const minor = !!a.guardian_name;
  const mt = lookups?.membership_types.find((m) => m.id === a.membership_type_id);
  const minimised = !!a.minimised_at;

  // --- Copy panel in myAthletics Add Member order
  const eaRows: [string, string | null, boolean?][] = [
    ['Title', a.title], ['First name', a.first_name], ['Last name', a.last_name], ['Date of birth', dmy(a.date_of_birth)], ['Sex at birth', a.sex_at_birth, true],
    ['House number/name', a.house], ['Postcode', a.postcode], ['Address line 1', a.address_line1], ['Address line 2', a.address_line2], ['Address line 3', a.address_line3], ['Town', a.town],
    ['Telephone', ukPhone(a.phone)], ['Email', a.email], ['Athletic status', a.athletic_status],
  ];
  const copyAll = () => eaRows.filter(([, v]) => v).map(([l, v]) => `${l}: ${v}`).join('\n');
  const copyPanel = h('section', { class: C.card, 'aria-labelledby': 'copy-title' },
    h('div', { class: 'flex items-center justify-between gap-3' }, h('h2', { id: 'copy-title', class: C.h2 }, 'Copy into myAthletics'),
      h('button', { class: `${C.btn2} min-h-8 px-3 py-1 text-xs`, onclick: async () => { await navigator.clipboard.writeText(copyAll()).catch(() => {}); toast('All fields copied as text.'); if (!copiedThisView.has(a.id)) { copiedThisView.add(a.id); auth.call('urn_log_copy', { id: a.id }).catch(() => {}); } } }, 'Copy all')),
    h('p', { class: `mt-1 ${C.muted}` }, 'Same order as Add Member. Open myAthletics in another tab and copy each field across.'),
    minimised ? h('p', { class: `mt-4 ${C.body}` }, `Supporting details were deleted on ${dmy(a.minimised_at)} under the retention policy.`) :
      h('div', { class: 'mt-3' }, eaRows.map(([l, v, s]) => copyRow(a.id, l, v, { sensitive: s }))),
    h('h3', { class: `mt-5 ${C.h3}` }, 'Club fields'),
    h('div', { class: 'mt-1' },
      copyRow(a.id, 'Membership Type', mt?.name ?? ''),
      copyRow(a.id, 'Membership Cost', a.membership_cost_pence != null ? (a.membership_cost_pence / 100).toFixed(2) : ''),
      copyRow(a.id, 'Request Payment', a.request_payment == null ? '' : a.request_payment ? 'Yes (ticked)' : 'No (unticked)'),
      copyRow(a.id, 'Roles', (a.roles ?? []).join(', ')),
      copyRow(a.id, 'Date of Election', dmy(a.date_of_election))),
    minor && !minimised ? h('div', null, h('h3', { class: `mt-5 ${C.h3}` }, 'Parent or guardian'),
      h('div', { class: 'mt-1' }, copyRow(a.id, 'Name', a.guardian_name), copyRow(a.id, 'Relationship', a.guardian_relationship), copyRow(a.id, 'Telephone', ukPhone(a.guardian_phone)), copyRow(a.id, 'Email', a.guardian_email),
        a.young_phone ? copyRow(a.id, "Athlete's mobile", ukPhone(a.young_phone)) : null, a.young_email ? copyRow(a.id, "Athlete's email", a.young_email) : null)) : null);

  // --- Triage
  const triage = h('section', { class: C.card, 'aria-labelledby': 'triage-title' },
    h('h2', { id: 'triage-title', class: C.h2 }, 'Before you register'),
    (a.flags ?? []).length ? h('ul', { class: 'mt-3 space-y-2' }, (a.flags as string[]).map((f) => h('li', { class: 'border-l-4 border-[var(--color-error)] bg-[var(--color-grey-50)] p-3' }, h('p', { class: 'font-body text-sm font-semibold text-[var(--color-error)]' }, FLAGS[f]?.[0] ?? f), h('p', { class: C.body }, FLAGS[f]?.[1] ?? '')))) : h('p', { class: `mt-2 ${C.body}` }, 'No flags.'),
    h('dl', { class: `mt-4 grid grid-cols-[11rem_1fr] gap-x-4 gap-y-1.5 ${C.body}` },
      ...[['Filled in by', SUBMITTED_BY[a.submitted_by] ?? a.submitted_by], ['Has a URN?', ({ yes: 'Yes', no: 'No', unsure: 'Not sure' } as any)[a.urn_answer] ?? a.urn_answer],
        ['URN given', a.existing_urn], ['EA registered name', a.ea_registered_name], ['EA registered DOB', dmy(a.ea_registered_dob)],
        ['Other club', ({ no: 'No', first_claim: 'First claim', second_claim: 'Second claim' } as any)[a.other_club] ?? a.other_club], ['Club name', a.club_name],
        ['Age group', ageLabel(a.age_category)], ['EA fee', money(a.fee_pence)], ['Received', when(a.created_at)]]
        .filter(([, v]) => v).flatMap(([k, v]) => [h('dt', { class: 'text-[var(--color-grey-500)]' }, k), h('dd', { class: 'text-[var(--color-grey-900)]' }, v)])),
    (a.flags ?? []).includes('possible_duplicate') && open ? h('div', { class: 'mt-4 flex flex-wrap gap-2' },
      a.duplicate_of ? h('button', { class: C.btnDanger, onclick: async () => { if (!(await dialog({ title: 'Withdraw as duplicate?', body: 'This links it to the earlier application and withdraws this one.', confirm: 'Withdraw as duplicate', danger: true }))) return; const r = await guarded(() => auth.call('urn_link_duplicate', { id: a.id, other_id: a.duplicate_of }), 'Withdrawn as duplicate.'); if (r !== undefined) viewDetail(a.id); } }, 'Duplicate: withdraw this one') : null,
      a.duplicate_of ? h('a', { href: `#/a/${a.duplicate_of}`, class: `${C.btn2}` }, 'Open the match') : null,
      a.athlete_id ? h('button', { class: C.btn2, onclick: async () => { const r = await guarded(() => auth.call('urn_resolve_duplicate', { id: a.id, decision: 'same_athlete' }), 'Marked as the same athlete (renewal).'); if (r !== undefined) viewDetail(a.id); } }, 'Same athlete, carry on') : null,
      h('button', { class: C.btn2, onclick: async () => { const r = await guarded(() => auth.call('urn_resolve_duplicate', { id: a.id, decision: 'not_duplicate' }), 'Flag cleared.'); if (r !== undefined) viewDetail(a.id); } }, 'Not a duplicate')) : null);

  // --- Staff fields form
  const mtSel = h('select', { class: `${C.input} mt-1`, disabled: !open, id: 'f-mt' }, h('option', { value: '' }, 'Choose'), (lookups?.membership_types ?? []).map((m) => h('option', { value: m.id, selected: m.id === a.membership_type_id }, `${m.name} (${money(m.cost_pence)})`)));
  const payBox = h('input', { type: 'checkbox', class: 'mt-1 h-5 w-5', id: 'f-pay', checked: !!a.request_payment, disabled: !open });
  const roleBoxes = (lookups?.roles ?? []).map((r) => h('label', { class: 'mr-4 inline-flex items-center gap-2 font-body text-sm' }, h('input', { type: 'checkbox', class: 'h-4 w-4', value: r, checked: (a.roles ?? []).includes(r), disabled: !open }), r));
  const election = h('input', { type: 'date', class: `${C.input} mt-1 max-w-[12rem]`, id: 'f-election', value: a.date_of_election ?? new Date().toISOString().slice(0, 10), disabled: !open });
  const assignee = h('select', { class: `${C.input} mt-1`, id: 'f-assignee', disabled: !open }, h('option', { value: '' }, 'Nobody'), (lookups?.staff ?? []).map((s) => h('option', { value: s, selected: s === a.assignee }, s)));
  const fundingSel = h('select', { class: `${C.input} mt-1`, id: 'f-funding', disabled: !open }, Object.entries(FUNDING).map(([v, l]) => h('option', { value: v, selected: v === a.funding }, l)));
  const subsidy = h('input', { class: `${C.input} mt-1 max-w-[8rem]`, id: 'f-subsidy', inputmode: 'decimal', value: a.subsidy_pence != null ? (a.subsidy_pence / 100).toFixed(2) : '', disabled: !open, placeholder: '0.00' });
  const subsidyWrap = h('div', { hidden: fundingSel.value !== 'subsidised' }, h('label', { for: 'f-subsidy', class: C.label }, 'Subsidy amount (£)'), subsidy);
  fundingSel.addEventListener('change', () => { subsidyWrap.hidden = fundingSel.value !== 'subsidised'; });
  const needsApproval = ['club_funded', 'subsidised'].includes(a.funding);
  const approval = needsApproval ? h('p', { class: `mt-2 font-body text-sm font-semibold ${a.funding_approved_at ? 'text-[var(--color-success)]' : 'text-[var(--color-error)]'}` },
    a.funding_approved_at ? `Approved by ${a.funding_approved_by} on ${dmy(a.funding_approved_at)}` : 'Awaiting admin approval',
    !a.funding_approved_at && isAdmin() && open ? h('button', { type: 'button', class: `ml-3 ${C.btn2} min-h-8 px-3 py-1 text-xs`, onclick: async () => { const r = await guarded(() => auth.call('urn_update', { id: a.id, patch: { approve_funding: true } }), 'Funding approved.'); if (r) renderDetail(r as any); } }, 'Approve') : null) : null;

  const fieldsForm = h('form', { class: `${C.card} space-y-4`, 'aria-labelledby': 'fields-title', onsubmit: async (e: Event) => {
    e.preventDefault();
    const patch: Record<string, unknown> = {
      request_payment: payBox.checked,
      roles: roleBoxes.map((l) => l.querySelector('input')!).filter((i) => i.checked).map((i) => i.value),
      date_of_election: election.value || null,
      assignee: assignee.value || null,
    };
    if (mtSel.value) patch.membership_type_id = mtSel.value;
    const subsidyPence = subsidy.value ? Math.round(parseFloat(subsidy.value) * 100) : null;
    if (fundingSel.value !== a.funding || (fundingSel.value === 'subsidised' && subsidyPence !== a.subsidy_pence)) {
      if (fundingSel.value === 'subsidised' && (subsidyPence == null || Number.isNaN(subsidyPence) || subsidyPence <= 0)) { toast('Enter the subsidy amount.', 'error'); return; }
      patch.funding = fundingSel.value; patch.subsidy_pence = fundingSel.value === 'subsidised' ? subsidyPence : null;
    }
    const r = await guarded(() => auth.call('urn_update', { id: a.id, patch }), 'Saved.');
    if (r) renderDetail(r as any);
  } },
    h('h2', { id: 'fields-title', class: C.h2 }, 'Club fields'),
    h('div', null, h('label', { for: 'f-mt', class: C.label }, 'Membership type'), mtSel, h('p', { class: `mt-1 ${C.muted}` }, `Cost: ${money(a.membership_cost_pence)} (fills in from the membership type)`)),
    h('div', { class: 'flex items-start gap-3' }, payBox, h('label', { for: 'f-pay', class: C.body }, h('strong', { class: 'text-[var(--color-grey-900)]' }, 'Request payment. '), 'Ticking this in myAthletics makes England Athletics email the family a payment request. Leave unticked if the club is paying.')),
    h('fieldset', null, h('legend', { class: C.label }, 'Roles'), h('div', { class: 'mt-1' }, roleBoxes)),
    h('div', null, h('label', { for: 'f-election', class: C.label }, 'Date of election'), election),
    h('div', { class: 'grid gap-4 sm:grid-cols-2' },
      h('div', null, h('label', { for: 'f-funding', class: C.label }, 'Funding'), fundingSel, approval),
      subsidyWrap),
    h('div', null, h('label', { for: 'f-assignee', class: C.label }, 'Assigned to'), assignee),
    open ? h('button', { type: 'submit', class: C.btn }, 'Save club fields') : h('p', { class: C.muted }, 'This application is closed.'));

  // --- Status actions
  const act = async (to: string, data: Record<string, unknown> = {}, msg = 'Status updated.') => {
    const r = await guarded(() => auth.call('urn_transition', { id: a.id, to_status: to, data }), msg);
    if (r) renderDetail(r as any);
  };
  const actions: HTMLElement[] = [];
  if (a.status === 'new' || a.status === 'awaiting_information') actions.push(h('button', { class: C.btn, onclick: () => act('ready_to_register') }, 'Mark ready to register'));
  if (a.status === 'new') actions.push(h('button', { class: C.btn2, onclick: async () => { const note = await dialog({ title: 'Awaiting information', body: 'What do you need from the applicant? This note is internal.', field: { label: 'Note', multiline: true, minLength: 3 }, confirm: 'Save' }); if (note) act('awaiting_information', { note }); } }, 'Awaiting information'));
  if (a.status === 'ready_to_register') actions.push(h('button', { class: C.btn, onclick: async () => { if (await dialog({ title: 'Submitted to England Athletics?', body: 'Confirm you have pressed Add Member in myAthletics for this athlete.', confirm: 'Yes, submitted' })) act('submitted_to_ea'); } }, 'Mark submitted to EA'));
  if (a.status === 'submitted_to_ea') actions.push(h('button', { class: C.btn, onclick: async () => { const urn = await dialog({ title: 'Record the URN', body: 'Enter the URN England Athletics issued.', field: { label: 'URN', pattern: '^[0-9]{6,12}$', placeholder: 'Digits only' }, confirm: 'Save URN' }); if (urn) act('urn_issued', { urn }); } }, 'Record URN'));
  if (a.status === 'urn_issued') actions.push(h('button', { class: C.btn, onclick: async () => { if (await dialog({ title: 'Mark completed?', body: 'This creates or updates the athlete record, emails the family that registration is complete (reference only, no details), and starts the 90-day clock to delete the supporting details.', confirm: 'Complete' })) act('completed', {}, 'Completed. Athlete record saved.'); } }, 'Mark completed'));
  if (open) {
    actions.push(h('button', { class: C.btn2, onclick: async () => {
      const t = await dialog({ title: 'Ask the applicant to get in touch', body: "Sends a short email with the reference only, asking them to contact the club. It doesn't include any of their details.", field: { label: 'Template', options: [['check_detail', 'We need to check a detail'], ['change_of_club', 'Please start your Change of Club']] }, confirm: 'Send email' });
      if (t) await guarded(() => auth.call('urn_request_info', { id: a.id, template: t }), 'Email queued.');
    } }, 'Email applicant'));
    actions.push(h('button', { class: C.btnDanger, onclick: async () => { const reason = await dialog({ title: 'Withdraw application', body: 'Use for duplicates, ineligible or cancelled requests. Supporting details are deleted after 90 days.', field: { label: 'Reason', multiline: true, minLength: 3 }, confirm: 'Withdraw', danger: true }); if (reason) act('withdrawn', { reason }, 'Withdrawn.'); } }, 'Withdraw'));
  }
  const back: Record<string, string> = { awaiting_information: 'new', ready_to_register: 'awaiting_information', submitted_to_ea: 'ready_to_register', urn_issued: 'submitted_to_ea' };
  if (isAdmin() && back[a.status]) actions.push(h('button', { class: `${C.link} font-body text-sm`, onclick: async () => { const note = await dialog({ title: `Move back to ${STATUS[back[a.status]]}?`, field: { label: 'Why?', multiline: true, minLength: 3 }, confirm: 'Move back' }); if (note) act(back[a.status], { note }); } }, `Move back to ${STATUS[back[a.status]]}`));

  const statusCard = h('section', { class: `${C.card} space-y-4`, 'aria-labelledby': 'status-title' },
    h('div', { class: 'flex flex-wrap items-center justify-between gap-2' }, h('h2', { id: 'status-title', class: C.h2 }, 'Status'), statusChip(a.status)),
    a.issued_urn ? h('p', { class: C.body }, 'URN: ', h('strong', { class: 'text-[var(--color-grey-900)]' }, a.issued_urn)) : null,
    h('div', { class: 'flex flex-wrap gap-2' }, actions));

  // --- Notes + history
  const noteInput = h('textarea', { class: `${C.input} min-h-20`, id: 'note-body', maxlength: '1000' });
  const notesCard = h('section', { class: `${C.card} space-y-3`, 'aria-labelledby': 'notes-title' },
    h('h2', { id: 'notes-title', class: C.h2 }, 'Internal notes'),
    notes.length ? h('ul', { class: 'space-y-3' }, notes.map((n) => h('li', { class: 'border-l-2 border-[var(--color-grey-300)] pl-3' }, h('p', { class: `${C.body} whitespace-pre-wrap text-[var(--color-grey-900)]` }, n.body), h('p', { class: C.muted }, `${n.author} · ${when(n.at)}`)))) : h('p', { class: C.muted }, 'No notes yet.'),
    !minimised ? h('form', { class: 'space-y-2', onsubmit: async (e: Event) => { e.preventDefault(); const body = noteInput.value.trim(); if (body.length < 2) return; const r = await guarded(() => auth.call('urn_add_note', { id: a.id, body }), 'Note added.'); if (r !== undefined) viewDetail(a.id); } },
      h('label', { for: 'note-body', class: 'sr-only' }, 'Add a note'), noteInput, h('button', { type: 'submit', class: C.btn2 }, 'Add note'), h('p', { class: C.muted }, 'Notes are deleted with the supporting details 90 days after completion.')) : null);
  // The submit function writes the first row itself (no from_status, no staff actor): fold it into the "Received" line.
  const initial = history.find((x) => !x.from_status && !x.actor);
  const historyCard = h('section', { class: C.card, 'aria-labelledby': 'history-title' },
    h('h2', { id: 'history-title', class: C.h2 }, 'History'),
    h('ol', { class: 'mt-3 space-y-2' },
      h('li', { class: C.body }, 'Received', initial ? [' · ', h('strong', { class: 'text-[var(--color-grey-900)]' }, STATUS[initial.to_status] ?? initial.to_status)] : null, ` · ${when(a.created_at)}`),
      history.filter((x) => x !== initial).map((x) => h('li', { class: C.body }, `${STATUS[x.from_status] ?? x.from_status ?? '—'} → `, h('strong', { class: 'text-[var(--color-grey-900)]' }, STATUS[x.to_status] ?? x.to_status), ` · ${x.actor ?? 'Applicant'} · ${when(x.at)}`, x.note ? h('span', { class: 'block text-[var(--color-grey-500)]' }, x.note) : null))));

  setView(h('div', { class: 'space-y-5' },
    h('a', { href: '#/', class: `${C.link} font-body text-sm` }, '← Applications'),
    h('div', { class: 'flex flex-wrap items-center gap-3' }, h('h1', { tabindex: '-1', class: C.h1 }, a.reference), h('span', { class: 'font-body text-lg text-[var(--color-grey-700)]' }, [a.first_name, a.last_name].filter(Boolean).join(' '))),
    h('div', { class: 'grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' },
      h('div', { class: 'space-y-5' }, copyPanel, triage),
      h('div', { class: 'space-y-5' }, statusCard, fieldsForm, notesCard, historyCard))));
}

// ---------------------------------------------------------------- athletes
const athleteState: { status: string; expiring: boolean } = { status: 'active', expiring: false };
async function viewAthletes() {
  const filters: Record<string, string> = {};
  if (athleteState.status) filters.status = athleteState.status;
  if (athleteState.expiring) filters.expiring = 'true';
  const rows = await guarded(() => auth.call<any[]>('urn_athletes_list', { filters }));
  if (!rows) return;
  const mtName = (id: string) => lookups?.membership_types.find((m) => m.id === id)?.name ?? '—';
  setView(h('div', { class: 'space-y-5' },
    h('div', { class: 'flex flex-wrap items-end justify-between gap-3' }, h('h1', { tabindex: '-1', class: C.h1 }, 'Athletes'), h('p', { class: C.muted }, 'Permanent registration records, kept while a member plus 6 years.')),
    h('div', { class: 'flex flex-wrap items-end gap-4' },
      h('label', null, h('span', { class: C.label }, 'Status'), h('select', { class: `${C.input} mt-1`, onchange: (e: Event) => { athleteState.status = (e.target as HTMLSelectElement).value; viewAthletes(); } },
        [['', 'Any'], ['active', 'Active'], ['lapsed', 'Lapsed'], ['left', 'Left']].map(([v, l]) => h('option', { value: v, selected: athleteState.status === v }, l)))),
      h('label', { class: 'inline-flex items-center gap-2 pb-2 font-body text-sm' }, h('input', { type: 'checkbox', class: 'h-4 w-4', checked: athleteState.expiring, onchange: (e: Event) => { athleteState.expiring = (e.target as HTMLInputElement).checked; viewAthletes(); } }), 'Registered this season (renewal list)')),
    rows.length ? h('div', { class: 'overflow-x-auto' }, h('table', { class: 'w-full border-collapse bg-white' },
      h('thead', null, h('tr', null, ['Name', 'Date of birth', 'URN', 'Status', 'Season', 'Membership', 'Funding'].map((t) => h('th', { class: C.th, scope: 'col' }, t)))),
      h('tbody', null, rows.map((r) => h('tr', { class: 'cursor-pointer hover:bg-[var(--color-grey-50)]', onclick: () => { location.hash = `#/athletes/${r.id}`; } },
        h('td', { class: C.td }, h('a', { href: `#/athletes/${r.id}`, class: C.link }, `${r.first_name} ${r.last_name}`)), h('td', { class: C.td }, dmy(r.date_of_birth)), h('td', { class: C.td }, r.urn ?? '—'),
        h('td', { class: C.td }, r.registration_status), h('td', { class: C.td }, r.season ?? '—'), h('td', { class: C.td }, mtName(r.membership_type_id)), h('td', { class: C.td }, FUNDING[r.funding] ?? r.funding ?? '—')))))) :
      h('div', { class: 'border-2 border-dashed border-[var(--color-grey-300)] px-6 py-12 text-center' }, h('p', { class: C.body }, 'No athlete records yet. They are created when an application is completed.'))));
}

async function viewAthlete(id: string) {
  const data = await guarded(() => auth.call<{ athlete: any; applications: any[] }>('urn_athlete_get', { id }));
  if (!data) { location.hash = '#/athletes'; return; }
  const x = data.athlete;
  const rows: [string, string][] = [['Date of birth', dmy(x.date_of_birth)], ['URN', x.urn ?? '—'], ['Registration status', x.registration_status], ['Season', x.season ?? '—'],
    ['Membership', lookups?.membership_types.find((m) => m.id === x.membership_type_id)?.name ?? '—'], ['Funding', FUNDING[x.funding] ?? x.funding ?? '—'],
    ['Processed by', `${x.processed_by ?? '—'}${x.processed_at ? ` on ${dmy(x.processed_at)}` : ''}`], ['Left', x.left_at ? dmy(x.left_at) : '—'], ['Keep until', x.retain_until ? dmy(x.retain_until) : 'While a member']];
  setView(h('div', { class: 'space-y-5' },
    h('a', { href: '#/athletes', class: `${C.link} font-body text-sm` }, '← Athletes'),
    h('h1', { tabindex: '-1', class: C.h1 }, `${x.first_name} ${x.last_name}`),
    x.retention_review_at ? h('p', { class: 'border-l-4 border-[var(--color-error)] bg-white p-3 font-body text-sm font-semibold text-[var(--color-error)]' }, 'This record is past its retention date and is waiting for an admin to review it.') : null,
    h('section', { class: C.card }, h('dl', { class: `grid grid-cols-[11rem_1fr] gap-x-4 gap-y-2 ${C.body}` }, rows.flatMap(([k, v]) => [h('dt', { class: 'text-[var(--color-grey-500)]' }, k), h('dd', { class: 'text-[var(--color-grey-900)]' }, v)]))),
    h('section', { class: C.card }, h('h2', { class: C.h2 }, 'Applications'), h('ul', { class: 'mt-2 space-y-1' }, data.applications.map((ap) => h('li', { class: C.body }, h('a', { href: `#/a/${ap.id}`, class: C.link }, ap.reference), ' ', statusChip(ap.status))))),
    isAdmin() ? h('section', { class: `${C.card} flex flex-wrap items-end gap-3` },
      h('label', null, h('span', { class: C.label }, 'Change status'), h('select', { class: `${C.input} mt-1`, id: 'ath-status' }, ['active', 'lapsed', 'left'].map((s) => h('option', { value: s, selected: s === x.registration_status }, s)))),
      h('button', { class: C.btn2, onclick: async () => { const v = (document.getElementById('ath-status') as HTMLSelectElement).value; const r = await guarded(() => auth.call('urn_athlete_set_status', { id: x.id, new_status: v }), 'Status updated.'); if (r !== undefined) viewAthlete(x.id); } }, 'Save'),
      h('p', { class: `w-full ${C.muted}` }, "Marking 'left' keeps the record for 6 years, then flags it for review.")) : null));
}

// ---------------------------------------------------------------- settings (admin)
async function viewSettings() {
  const s = await guarded(() => auth.call<any>('urn_settings_get'));
  if (!s) return;
  const today = new Date().toISOString().slice(0, 10);
  const save = async (section: string, rows: unknown[]) => { const r = await guarded(() => auth.call('urn_settings_save', { section, rows }), 'Saved.'); if (r !== undefined) { lookups = await auth.call('urn_lookups'); viewSettings(); } };

  // Fees
  const fees = [...s.fees].sort((x: any, y: any) => (x.valid_from + x.age_category).localeCompare(y.valid_from + y.age_category));
  const fSeason = h('input', { class: C.input, placeholder: '2027/28', id: 'fee-season' });
  const fCat = h('select', { class: C.input, id: 'fee-cat' }, (lookups?.age_categories ?? []).map((c) => h('option', { value: c }, ageLabel(c))));
  const fAmt = h('input', { class: C.input, inputmode: 'decimal', placeholder: '24.00', id: 'fee-amt' });
  const fFrom = h('input', { class: C.input, type: 'date', id: 'fee-from' });
  const fTo = h('input', { class: C.input, type: 'date', id: 'fee-to' });
  const feeCard = h('section', { class: `${C.card} space-y-4` }, h('h2', { class: C.h2 }, 'England Athletics fees'),
    h('p', { class: C.muted }, 'The fee for each application is taken from the row valid on the day it is received, and saved with it. Past rows cannot change.'),
    h('div', { class: 'overflow-x-auto' }, h('table', { class: 'w-full border-collapse' }, h('thead', null, h('tr', null, ['Season', 'Age group', 'Fee', 'From', 'To'].map((t) => h('th', { class: C.th }, t)))),
      h('tbody', null, fees.map((f: any) => h('tr', { class: f.valid_from <= today && f.valid_to >= today ? 'bg-[var(--color-grey-50)] font-semibold' : '' }, h('td', { class: C.td }, f.season), h('td', { class: C.td }, ageLabel(f.age_category)), h('td', { class: C.td }, money(f.fee_pence)), h('td', { class: C.td }, dmy(f.valid_from)), h('td', { class: C.td }, dmy(f.valid_to))))))),
    h('form', { class: 'grid gap-3 sm:grid-cols-6 sm:items-end', onsubmit: (e: Event) => { e.preventDefault(); const p = Math.round(parseFloat(fAmt.value) * 100); if (!fSeason.value || !p || !fFrom.value || !fTo.value) { toast('Fill in every fee field.', 'error'); return; } save('fees', [{ season: fSeason.value.trim(), age_category: fCat.value, fee_pence: p, valid_from: fFrom.value, valid_to: fTo.value }]); } },
      ...[['fee-season', 'Season', fSeason], ['fee-cat', 'Age group', fCat], ['fee-amt', 'Fee (£)', fAmt], ['fee-from', 'From', fFrom], ['fee-to', 'To', fTo]].map(([id, l, el]) => h('div', null, h('label', { for: id as string, class: C.label }, l as string), h('div', { class: 'mt-1' }, el as HTMLElement))),
      h('button', { type: 'submit', class: C.btn }, 'Add fee')));

  // Generic editable list
  const listEditor = (title: string, hint: string, section: string, rows: any[], cols: { key: string; label: string; type: 'text' | 'money' | 'bool' | 'int' | 'select'; options?: string[]; readonlyExisting?: boolean }[], blank: any) => {
    const body = h('tbody');
    const addRow = (r: any, isNew: boolean) => body.append(h('tr', { 'data-row': '' }, cols.map((c) => {
      const v = r[c.key];
      const ro = c.readonlyExisting && !isNew;
      const el = c.type === 'bool' ? h('input', { type: 'checkbox', class: 'h-4 w-4', checked: !!v, 'data-key': c.key, 'data-type': c.type })
        : c.type === 'select' ? h('select', { class: C.input, 'data-key': c.key, 'data-type': c.type, disabled: ro }, (c.options ?? []).map((o) => h('option', { value: o, selected: o === v }, o)))
          : h('input', { class: C.input, value: c.type === 'money' ? (v == null ? '' : (v / 100).toFixed(2)) : (v ?? ''), 'data-key': c.key, 'data-type': c.type, readonly: ro, 'aria-label': c.label, inputmode: c.type === 'text' ? undefined : 'decimal' });
      return h('td', { class: C.td }, el);
    })));
    rows.forEach((r) => addRow(r, false));
    return h('section', { class: `${C.card} space-y-3` }, h('h2', { class: C.h2 }, title), h('p', { class: C.muted }, hint),
      h('div', { class: 'overflow-x-auto' }, h('table', { class: 'w-full border-collapse' }, h('thead', null, h('tr', null, cols.map((c) => h('th', { class: C.th }, c.label)))), body)),
      h('div', { class: 'flex gap-2' },
        h('button', { class: C.btn2, onclick: () => addRow(blank, true) }, 'Add row'),
        h('button', { class: C.btn, onclick: () => {
          const out = [...body.querySelectorAll('tr[data-row]')].map((tr) => {
            const o: any = {};
            tr.querySelectorAll<HTMLInputElement>('[data-key]').forEach((el) => {
              const t = el.dataset.type; const k = el.dataset.key!;
              o[k] = t === 'bool' ? el.checked : t === 'money' ? Math.round(parseFloat(el.value || '0') * 100) : t === 'int' ? parseInt(el.value || '0', 10) : el.value.trim();
            });
            return o;
          }).filter((o) => cols.every((c) => c.type !== 'text' || o[c.key] !== ''));
          save(section, out);
        } }, 'Save')));
  };

  const optionsRows = [...s.options].sort((x: any, y: any) => x.kind.localeCompare(y.kind) || x.sort - y.sort);
  setView(h('div', { class: 'space-y-5' },
    h('h1', { tabindex: '-1', class: C.h1 }, 'Settings'),
    h('p', { class: 'border-l-4 border-[var(--color-track-orange)] bg-white p-4 font-body text-sm text-[var(--color-grey-700)]' }, 'Dropdown wording must match myAthletics exactly. Check each list against the myAthletics screenshots. To retire a value, untick Active rather than renaming it.'),
    feeCard,
    listEditor('Membership types', 'As they appear in myAthletics. Cost fills in on each application.', 'membership_types', [...s.membership_types].sort((x: any, y: any) => x.sort - y.sort),
      [{ key: 'name', label: 'Name', type: 'text', readonlyExisting: true }, { key: 'cost_pence', label: 'Cost (£)', type: 'money' }, { key: 'includes_ea_fee', label: 'Includes EA fee', type: 'bool' }, { key: 'active', label: 'Active', type: 'bool' }, { key: 'sort', label: 'Order', type: 'int' }],
      { name: '', cost_pence: 0, includes_ea_fee: false, active: true, sort: 0 }),
    listEditor('Roles', 'Roles staff can tick for each member.', 'roles', [...s.roles].sort((x: any, y: any) => x.sort - y.sort),
      [{ key: 'name', label: 'Name', type: 'text', readonlyExisting: true }, { key: 'active', label: 'Active', type: 'bool' }, { key: 'sort', label: 'Order', type: 'int' }], { name: '', active: true, sort: 0 }),
    listEditor('Form choices', 'Title, sex at birth and athletic status options shown on the public form.', 'options', optionsRows,
      [{ key: 'kind', label: 'List', type: 'select', options: ['title', 'sex_at_birth', 'athletic_status'], readonlyExisting: true }, { key: 'value', label: 'Value', type: 'text', readonlyExisting: true }, { key: 'active', label: 'Active', type: 'bool' }, { key: 'sort', label: 'Order', type: 'int' }],
      { kind: 'title', value: '', active: true, sort: 0 }),
    listEditor('Age rules', 'Age on the day of the request decides the age group and fee row.', 'age_rules', [...s.age_rules].sort((x: any, y: any) => x.min_age - y.min_age),
      [{ key: 'age_category', label: 'Age group', type: 'text', readonlyExisting: true }, { key: 'min_age', label: 'Min age', type: 'int' }, { key: 'max_age', label: 'Max age', type: 'int' }, { key: 'rule', label: 'Rule', type: 'select', options: ['declare_only', 'must_register'] }],
      { age_category: '', min_age: 0, max_age: 0, rule: 'must_register' })));
}

// ---------------------------------------------------------------- staff access (admin)
async function viewAccess() {
  const rows = await guarded(() => auth.call<any[]>('urn_staff_list'));
  if (!rows) return;
  const saveRow = async (email: string, role: string, active: boolean, alerts: boolean) => {
    const r = await guarded(() => auth.call('urn_staff_save', { email, role, active, alerts }), 'Access updated.');
    if (r !== undefined) { lookups = await auth.call('urn_lookups'); viewAccess(); }
  };
  const newEmail = h('input', { class: C.input, type: 'email', id: 'new-staff-email', placeholder: 'name@trackacademy.co.uk' });
  const newRole = h('select', { class: C.input, id: 'new-staff-role' }, h('option', { value: 'processor' }, 'Processor'), h('option', { value: 'admin' }, 'Admin'));
  setView(h('div', { class: 'space-y-5' },
    h('h1', { tabindex: '-1', class: C.h1 }, 'Staff access'),
    h('p', { class: C.body }, 'Only people listed and active here can see URN applications. Admins can export, change settings and manage access. Processors can work on applications. Everyone needs an authenticator app.'),
    h('div', { class: 'overflow-x-auto' }, h('table', { class: 'w-full border-collapse bg-white' },
      h('thead', null, h('tr', null, ['Email', 'Role', 'Active', 'Gets alerts', 'Authenticator', ''].map((t) => h('th', { class: C.th }, t)))),
      h('tbody', null, rows.map((r) => {
        const role = h('select', { class: C.input, 'aria-label': `Role for ${r.email}` }, h('option', { value: 'processor', selected: r.urn_role === 'processor' }, 'Processor'), h('option', { value: 'admin', selected: r.urn_role === 'admin' }, 'Admin'));
        const active = h('input', { type: 'checkbox', class: 'h-4 w-4', checked: r.active, 'aria-label': `Active for ${r.email}` });
        const alerts = h('input', { type: 'checkbox', class: 'h-4 w-4', checked: r.receives_alerts, 'aria-label': `Alerts for ${r.email}` });
        return h('tr', null, h('td', { class: C.td }, r.email), h('td', { class: C.td }, role), h('td', { class: C.td }, active), h('td', { class: C.td }, alerts),
          h('td', { class: C.td }, r.mfa_enrolled ? h('span', { class: 'text-[var(--color-success)]' }, 'Set up') : h('span', { class: 'text-[var(--color-grey-500)]' }, 'Not yet')),
          h('td', { class: C.td }, h('button', { class: `${C.btn2} min-h-8 px-3 py-1 text-xs`, onclick: () => saveRow(r.email, role.value, active.checked, alerts.checked) }, 'Save')));
      })))),
    h('form', { class: `${C.card} grid gap-3 sm:grid-cols-[2fr_1fr_auto] sm:items-end`, onsubmit: (e: Event) => { e.preventDefault(); const em = newEmail.value.trim().toLowerCase(); if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(em)) { toast('Enter an email address.', 'error'); return; } saveRow(em, newRole.value, true, false); } },
      h('div', null, h('label', { for: 'new-staff-email', class: C.label }, 'Add a person'), h('div', { class: 'mt-1' }, newEmail)),
      h('div', null, h('label', { for: 'new-staff-role', class: C.label }, 'Role'), h('div', { class: 'mt-1' }, newRole)),
      h('button', { type: 'submit', class: C.btn }, 'Add'),
      h('p', { class: `sm:col-span-3 ${C.muted}` }, 'A new person also needs a Track Academy staff account and a sign-in invite. Ask Calvin to set those up.'))));
}

// ---------------------------------------------------------------- audit (admin)
const auditState: { staff_email: string; action: string } = { staff_email: '', action: '' };
async function viewAudit() {
  const filters: Record<string, string> = {};
  if (auditState.staff_email) filters.staff_email = auditState.staff_email;
  if (auditState.action) filters.action = auditState.action;
  const rows = await guarded(() => auth.call<any[]>('urn_audit_list', { filters }));
  if (!rows) return;
  const actions = ['list', 'view', 'update', 'export', 'copy', 'settings', 'access'];
  setView(h('div', { class: 'space-y-5' },
    h('div', { class: 'flex flex-wrap items-end justify-between gap-3' }, h('h1', { tabindex: '-1', class: C.h1 }, 'Audit log'), h('p', { class: C.muted }, 'Latest 200 entries. Every list, view, change, copy and export is recorded.')),
    h('div', { class: 'flex flex-wrap gap-4' },
      h('label', null, h('span', { class: C.label }, 'Person'), h('select', { class: `${C.input} mt-1`, onchange: (e: Event) => { auditState.staff_email = (e.target as HTMLSelectElement).value; viewAudit(); } }, h('option', { value: '' }, 'Anyone'), (lookups?.staff ?? []).map((s) => h('option', { value: s, selected: s === auditState.staff_email }, s)))),
      h('label', null, h('span', { class: C.label }, 'Action'), h('select', { class: `${C.input} mt-1`, onchange: (e: Event) => { auditState.action = (e.target as HTMLSelectElement).value; viewAudit(); } }, h('option', { value: '' }, 'Any'), actions.map((a) => h('option', { value: a, selected: a === auditState.action }, a))))),
    h('div', { class: 'overflow-x-auto' }, h('table', { class: 'w-full border-collapse bg-white' },
      h('thead', null, h('tr', null, ['When', 'Person', 'Action', 'Records', 'Detail'].map((t) => h('th', { class: C.th }, t)))),
      h('tbody', null, rows.map((r) => h('tr', null, h('td', { class: `${C.td} whitespace-nowrap` }, when(r.at)), h('td', { class: C.td }, r.staff_email), h('td', { class: C.td }, r.action),
        h('td', { class: C.td }, r.application_ids?.length === 1 ? h('a', { href: `#/a/${r.application_ids[0]}`, class: C.link }, 'Open') : r.application_ids?.length ? `${r.application_ids.length} records` : '—'),
        h('td', { class: `${C.td} font-mono text-xs` }, r.detail ? JSON.stringify(r.detail) : ''))))))));
}

// ---------------------------------------------------------------- router + boot
async function route() {
  if (!me) return;
  renderNav();
  resetIdle();
  const r = location.hash || '#/';
  const m = r.match(/^#\/a\/([0-9a-f-]{36})$/i);
  const ma = r.match(/^#\/athletes\/([0-9a-f-]{36})$/i);
  root.replaceChildren(h('p', { class: C.muted, role: 'status' }, 'Loading…'));
  if (m) return viewDetail(m[1]);
  if (ma) return viewAthlete(ma[1]);
  if (r === '#/athletes') return viewAthletes();
  if (r === '#/settings' && isAdmin()) return viewSettings();
  if (r === '#/access' && isAdmin()) return viewAccess();
  if (r === '#/audit' && isAdmin()) return viewAudit();
  return viewList();
}

export async function boot(message?: string) {
  root = document.getElementById('staff-root')!;
  document.getElementById('staff-nav')!.hidden = true;
  const linkError = auth.consumeRedirect();
  const s = await auth.session();
  if (!s) { me = null; viewSignIn(linkError ?? message); return; }
  if (auth.aal(s) !== 'aal2') {
    let fs: Awaited<ReturnType<typeof auth.factors>>;
    try { fs = await auth.factors(s); } catch { await auth.signOut(); viewSignIn('Your sign-in has expired. Request a new link.'); return; }
    const verified = fs.find((f) => f.factor_type === 'totp' && f.status === 'verified');
    if (verified) viewChallenge(s, verified.id); else viewEnrol(s);
    return;
  }
  try {
    me = await auth.call('urn_me');
    lookups = await auth.call('urn_lookups');
  } catch (e) {
    me = null;
    const denied = /denied/i.test(String((e as Error).message));
    setView(gateCard(h('h1', { tabindex: '-1', class: C.h1 }, denied ? "You don't have access" : 'Something went wrong'),
      h('p', { class: `mt-3 ${C.body}` }, denied ? "Your account isn't set up for URN registrations. Ask a URN admin if you need access." : friendly(e)),
      h('button', { class: `mt-5 ${C.btn2}`, onclick: async () => { await auth.signOut(); boot(); } }, 'Sign out')));
    return;
  }
  route();
}

export function start() {
  window.addEventListener('hashchange', () => { if (!/access_token|error_code/.test(location.hash)) route(); });
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, () => { if (me) resetIdle(); }, { passive: true });
  document.getElementById('staff-idle-stay')?.addEventListener('click', () => { auth.session(); resetIdle(); });
  boot();
}
