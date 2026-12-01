const KEY = 'sernbeld.screen-orientation.v1';
const OPTIONS = [['landscape-primary','가로'], ['portrait','세로'], ['any','자동']];
const DEFAULT = OPTIONS[0][0];
const valid = value => OPTIONS.some(([mode]) => mode === value);

// Device preference, independent of game progress. Native rotation alone owns the viewport.
export function createOrientationPreference({orientation = globalThis.screen?.orientation, storage} = {}) {
  try { storage ??= globalThis.localStorage; } catch {}
  let mode = DEFAULT, saved = false, pending = null;
  const supported = typeof orientation?.lock === 'function';
  let message = supported ? '' : '이 환경은 화면 방향 전환을 지원하지 않아. 기기를 직접 돌려 줘.';
  try {
    const value = storage?.getItem(KEY);
    if (valid(value)) { mode = value; saved = true; }
  } catch {}

  function apply(value, persist) {
    if (!valid(value) || pending || !supported) return Promise.resolve(false);
    // `unlock()` returns to the manifest's landscape default. `any` explicitly allows both axes.
    pending = (async () => {
      try {
        await orientation.lock(value);
        mode = value;
        message = '';
        if (persist) {
          try { if (!storage) throw new Error('storage unavailable'); storage.setItem(KEY, value); }
          catch { message = '방향은 적용했지만 설정을 저장하지 못했어.'; }
        }
        return true;
      } catch {
        message = '화면 방향을 적용하지 못했어. 지원되는 설치 앱에서 다시 시도하거나 기기를 직접 돌려 줘.';
        return false;
      }
    })();
    const task = pending;
    void task.then(() => { if (pending === task) pending = null; });
    return task;
  }

  return {
    get mode() { return mode; },
    get message() { return message; },
    get busy() { return pending !== null; },
    get supported() { return supported; },
    whenIdle: () => pending ?? Promise.resolve(),
    restore: () => saved ? apply(mode, false) : Promise.resolve(false),
    select: value => apply(value, true)
  };
}

export function mountOrientationSetting(body, preference) {
  const doc = body.ownerDocument;
  const field = doc.createElement('div'); field.className = 'system-menu-field';
  const label = doc.createElement('span'); label.textContent = '화면 방향';
  const group = doc.createElement('div'); group.className = 'system-menu-choices';
  group.setAttribute('role','group'); group.setAttribute('aria-label','화면 방향');
  const note = doc.createElement('p'); note.className = 'system-menu-note';
  note.setAttribute('role','status');
  const buttons = OPTIONS.map(([value, title]) => {
    const button = doc.createElement('button'); button.type = 'button';
    button.className = 'system-menu-choice'; button.textContent = title;
    button.addEventListener('click', async () => {
      const task = preference.select(value);
      sync();
      await task;
      sync();
    });
    group.append(button);
    return [value, button];
  });
  function sync() {
    for (const [value, button] of buttons) {
      button.setAttribute('aria-pressed', String(preference.mode === value));
      button.disabled = preference.busy || !preference.supported;
    }
    note.textContent = preference.busy ? '화면 방향 적용 중…' : preference.message;
    note.hidden = !note.textContent;
  }
  field.append(label, group, note); body.append(field);
  sync();
  if (preference.busy) void preference.whenIdle().then(sync);
}
