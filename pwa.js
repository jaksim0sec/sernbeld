// SERNBELD PWA lifecycle: never force-reload a player during gameplay.
(() => {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) return;
  let registration, updateNotice, checkedWorker, noticedWorker;
  let refreshing = false, activationRequested = false, revisionCheckInFlight = false;
  let lastCheck = 0;
  const watchedInstallers = new WeakSet();
  // The installed worker, not a collection of independently cached file headers,
  // is the release identity. Legacy workers may not answer the version request.
  const workerVersion = worker => {
    if (!worker || typeof MessageChannel === 'undefined') return Promise.resolve(null);
    return new Promise(resolve => {
      const channel = new MessageChannel();
      let settled = false;
      const finish = version => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        channel.port1.close();
        resolve(/^sernbeld-pwa-\d+$/.test(version || '') ? version : null);
      };
      const timer = setTimeout(() => finish(null), 1200);
      channel.port1.onmessage = e => finish(e.data?.version);
      try { worker.postMessage({type:'GET_VERSION'}, [channel.port2]); }
      catch { finish(null); }
    });
  };
  const clearNotice = () => {
    updateNotice?.remove();
    updateNotice = undefined;
    noticedWorker = undefined;
  };
  const notice = (worker, current, target) => {
    if (noticedWorker === worker) return;
    clearNotice();
    const panel = document.createElement('div');
    panel.id = 'pwaUpdateNotice';
    panel.setAttribute('role', 'status');
    panel.className = 'ui-hud-surface pwa-update-notice';
    const label = document.createElement('span');
    const number = version => version?.replace('sernbeld-pwa-', '');
    label.textContent = target
      ? (current ? '새 버전 ' + number(current) + ' → ' + number(target) : '새 버전 · ' + number(target))
      : '업데이트 준비됨 · 버전 미확인';
    const button = document.createElement('button');
    button.type = 'button';
    button.textContent = '업데이트';
    button.setAttribute('aria-label', '게임 새 버전 적용');
    button.className = 'pwa-update-action';
    button.addEventListener('click', () => {
      if (activationRequested || refreshing) return;
      if (registration?.waiting !== worker) { watch(); return; }
      activationRequested = true;
      button.disabled = true;
      button.textContent = '적용 중…';
      worker.postMessage({type:'SKIP_WAITING'});
    });
    panel.append(label, button);
    (document.body || document.documentElement).append(panel);
    updateNotice = panel;
    noticedWorker = worker;
  };
  const watch = async () => {
    const installing = registration?.installing;
    if (installing && !watchedInstallers.has(installing)) {
      watchedInstallers.add(installing);
      installing.addEventListener('statechange', watch);
    }
    if (activationRequested || refreshing) return;
    const worker = registration?.waiting;
    const controller = navigator.serviceWorker.controller;
    if (!worker || !controller) {
      checkedWorker = undefined;
      clearNotice();
      return;
    }
    if (checkedWorker === worker) return;
    checkedWorker = worker;
    if (noticedWorker !== worker) clearNotice();
    const [current,target] = await Promise.all([workerVersion(controller),workerVersion(worker)]);
    if (registration?.waiting !== worker || checkedWorker !== worker || activationRequested || refreshing) return;
    if (current && target && current === target) return;
    notice(worker,current,target);
  };
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    if (!activationRequested) { watch(); return; }
    refreshing = true;
    // Reload only after the user explicitly requests activation.
    location.reload();
  });
  const check = async () => {
    if (!registration || (!registration.active && !navigator.serviceWorker.controller) || !navigator.onLine || revisionCheckInFlight) return;
    if (Date.now() - lastCheck < 5000) return;
    revisionCheckInFlight = true;
    lastCheck = Date.now();
    try {
      // Native update detection verifies script bytes; notify only after install.
      await registration.update();
    } catch {
      // Don't disrupt play while temporarily offline.
    } finally {
      revisionCheckInFlight = false;
      watch();
    }
  };
  window.addEventListener('online', check);
  window.addEventListener('pageshow', check);
  window.addEventListener('focus', check);
  window.setInterval(() => {
    if (document.visibilityState === 'visible') check();
  }, 30 * 1000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') check();
  });
  // Cold startup is the highest priority. Do not compete with mandatory
  // model downloads and world generation for CPU, memory and bandwidth.
  // Existing installations can detect updates before game initialization.
  // First-time precaching remains deferred until the game is ready.
  navigator.serviceWorker.getRegistration?.('./').then(value => {
    if (!value || registration) return;
    registration = value;
    watch();
    registration.addEventListener('updatefound', watch);
    check();
  }).catch(() => {});
  let started=false;
  function startOffline(){
    if(started)return;started=true;
    if(registration)return;
    navigator.serviceWorker.register('./sw.js', {scope: './', updateViaCache: 'none'})
      .then(value => {
        registration = value;
        watch();
        registration.addEventListener('updatefound', watch);
        check();
      })
      .catch(error => {
        console.warn('[PWA] Offline mode unavailable:', error);
      });
  }
  function afterCharacterCreation(){
    const chooser=document.getElementById('character-chooser');
    if(chooser?.open){
      const observer=new MutationObserver(()=>{
        if(!chooser.open){observer.disconnect();setTimeout(startOffline,0);}
      });
      observer.observe(chooser,{attributes:true,attributeFilter:['open']});
    }else setTimeout(startOffline,0);
  }
  const loading=document.getElementById('loading');
  if(loading&&!loading.classList.contains('done')){
    const observer=new MutationObserver(()=>{
      if(loading.classList.contains('done')){observer.disconnect();afterCharacterCreation();}
    });
    observer.observe(loading,{attributes:true,attributeFilter:['class']});
  }else afterCharacterCreation();
})();
