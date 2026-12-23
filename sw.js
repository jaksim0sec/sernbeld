/* SERNBELD offline cache. Keep network as authority whenever reachable.
 * Version changes force a clean install; network-first fetches also refresh unchanged-SW deployments.
 * Never serve cached HTML or JS while the network returns a successful newer response.
 */
const VERSION = 'sernbeld-pwa-357';
const PREFIX = 'sernbeld-pwa-';
const SHELL = VERSION + '-shell';
const RUNTIME = VERSION + '-runtime';
const BASE = new URL(self.registration.scope);
const OFFLINE_FILES = [
  './', './index.html', './game.js', './pwa.js', './manifest.webmanifest',
  './assets/ui/items/aether_petal.webp', './assets/ui/items/apprentice_dagger.webp', './assets/ui/items/clear_crystal.webp',
  './assets/ui/items/field_herb.webp', './assets/ui/items/mist_star.webp', './assets/ui/items/pine_cap.webp',
  './assets/ui/items/river_pebble.webp', './assets/ui/items/roadside_mugwort.webp', './assets/ui/items/round_clover.webp',
  './assets/ui/items/salt_star_herb.webp', './assets/ui/items/seashell.webp', './assets/ui/items/skeleton_archer_bow.webp',
  './assets/ui/items/skeleton_king_open_grimoire.webp', './assets/ui/items/skeleton_mage_staff.webp', './assets/ui/items/skeleton_soldier_sword.webp',
  './assets/ui/items/sunpetal.webp', './assets/ui/items/training_bow.webp', './assets/ui/items/training_greatsword.webp',
  './assets/ui/items/training_sword.webp', './assets/ui/items/training_wand.webp', './assets/ui/items/wave_cap_mushroom.webp',
  './assets/ui/items/wind_blossom.webp', './assets/ui/items/woodcutter_axe.webp',
  './src/core/game-events.js', './src/core/entity-registry.js', './src/core/inventory.js', './src/core/shared-items.js',
  './src/core/region-lifecycle.js', './src/core/npc-dialogue.js', './src/core/npc-topic.js', './src/core/skill-engine.js', './src/core/skill-fragments.js', './src/core/mana-natures.js',
  './src/core/living-world-registry.js', './src/core/living-world-state.js', './src/core/npc-behavior.js',
  './src/core/npc-scheduler.js', './src/core/npc-movement.js', './src/core/resident-activity.js', './src/core/living-world-runtime.js', './src/core/world-society.js', './src/core/npc-conversation.js',
  './src/core/serneld-content.js', './src/core/serneld-layout.js', './src/core/serneld-runtime.js',
  './src/entities/character/skeleton-rig.js',
  './src/world/town-v14.js',
  './src/world/architecture-assets.js', './src/world/architecture-kit.js',
  './assets/models/buildings/blacksmith-v10/manifest.json',
  './assets/models/buildings/blacksmith-v10/model.00.part',
  './assets/models/buildings/blacksmith-v10/model.01.part',
  './assets/models/buildings/blacksmith-v10/model.02.part',
  './assets/models/buildings/blacksmith-v10/model.03.part',
  './assets/models/buildings/blacksmith-v10/model.04.part',
  './assets/models/buildings/blacksmith-v10/model.05.part',
  './assets/models/buildings/blacksmith-v10/model.06.part',
  './assets/models/buildings/blacksmith-v10/model.07.part',
  './assets/models/buildings/blacksmith-v10/model.08.part',
  './assets/models/buildings/blacksmith-v10/model.09.part',
  './assets/models/buildings/blacksmith-v10/model.10.part',
  './assets/models/buildings/blacksmith-v10/model.11.part',
  './assets/textures/architecture/broken-color-v1/wood.png',
  './assets/textures/architecture/broken-color-v1/stone.png',
  './assets/textures/architecture/broken-color-v1/plaster.png',
  './assets/textures/architecture/broken-color-v1/tile.png',
  './assets/textures/architecture/broken-color-v1/cloth.png',
  './assets/textures/architecture/broken-color-v1/iron.png',
  './assets/textures/architecture/broken-color-v1/brass.png',
  './assets/textures/architecture/broken-color-v1/glass.png', './src/core/world-placement.js', './src/core/world-layout.js', './src/core/world-location-migration.js',
  './src/core/world-collision.js', './src/core/world-collision-legacy.js', './src/core/world-collision-runtime.js',
  './src/core/npc-requests.js',
  './src/core/npc-participation.js',
  './src/core/skill-library.js', './src/core/skill-cycle.js', './src/core/skill-runner.js', './src/ui/skill-workbench.js',
  './src/ui/skill-orbit-model.js', './src/ui/screen-orientation.js', './src/ui/entity-health-arcs.js',
  './src/entities/character/appearance.js',
  './src/entities/character/hair/catalog.js',
  './src/entities/character/hair/geometry.js',
  './src/entities/character/hair/styles.js',
  './src/entities/character/hair/fringe.js',
  './src/entities/character/hair/material.js',
  './src/entities/character/hair/runtime.js',
  './src/entities/character/reference-eyes.js',
  './src/entities/character/reference-eye-contours.js',
  './src/entities/character/avatar-motion.js',
  './src/entities/character/schoolyard-motion.js',
  './src/entities/character/motion-experiment.js',
  './src/entities/character/claude-motion-reference.js',
  './src/entities/character/gesture-registry.js',
  './src/entities/character/gesture-retarget.js',
  './src/entities/character/weapon-carry.js', './src/entities/character/weapon-dissolve.js', './src/render/preview-scene.js',
  './src/entities/character/training-weapons.js', './src/render/gltf-world-material.js', './src/render/materials/painterly-standard.js',
  './assets/models/weapons/training_sword_v2.glb', './assets/models/weapons/training_greatsword_v3.glb',
  './assets/models/weapons/training_bow_v3.glb', './assets/models/weapons/training_staff_v3.glb',
  './src/entities/character/gesture-lab.js', './src/core/lab-training-target.js', './src/core/combat-resolver.js', './src/core/combat-control.js', './src/core/combat-numbers.js', './src/core/combat-actions.js', './src/core/combat-encounter.js', './src/core/entity-stats.js',
  './src/entities/character/gesture-props.js', './src/entities/character/combat-reaction.js', './src/entities/character/lab-combatant.js',
  './src/entities/character/combat-stance.js', './src/entities/character/presentation-turn.js',
  './src/entities/character/schoolyard-reference-clips.js',
  './src/entities/character/studio-geometry.js',
  './src/entities/character/studio-model.js', './src/entities/character/resident-gesture.js',
  './src/entities/character/clothing/registry.js',
  './src/entities/character/clothing/baker-boy-cap.js', './src/entities/character/clothing/baker-boy-cap-source.js',
  './assets/models/clothing/baker-boy-cap-v1/manifest.json',
  './assets/models/clothing/baker-boy-cap-v1/runtime.00.part',
  './assets/models/clothing/baker-boy-cap-v1/runtime.01.part',
  './assets/models/clothing/baker-boy-cap-v1/runtime.02.part',
  './assets/models/clothing/baker-boy-cap-v1/runtime.03.part',
  './assets/models/clothing/baker-boy-cap-v1/runtime.04.part',
  './src/entities/character/clothing/collar.js', './src/entities/character/clothing/female-collar-fit.js',
  './src/entities/character/clothing/shirt.js',
  './src/entities/character/clothing/shirt-binding.js',
  './src/entities/character/clothing/garment-binding.js',
  './src/entities/character/clothing/limb-fit.js',
  './src/entities/character/clothing/garment-pose.js',
  './src/entities/character/clothing/shirt-source.js',
  './src/entities/character/clothing/pants-source.js',
  './src/entities/character/clothing/pants.js',
  './assets/models/clothing/pants-v1/pants_female.json.gz',
  './assets/models/clothing/pants-v1/manifest.json',
  './assets/models/clothing/runtime-bindings-v1.json.gz',
  './assets/models/clothing/shirt-v1/female/runtime.json',
  './assets/models/clothing/shirt-v1/female/runtime.00.part',
  './assets/models/clothing/shirt-v1/female/runtime.01.part',
  './assets/models/clothing/shirt-v1/female/runtime.02.part',
  './assets/models/clothing/shirt-v1/female/runtime.03.part',
  './assets/models/clothing/shirt-v1/female/runtime.04.part',
  './assets/models/clothing/shirt-v1/female/runtime.05.part',
  './assets/models/clothing/shirt-v1/female/runtime.06.part',
  './src/entities/character/studio-source.js',
  './src/entities/character/studio-integration.js',
  './src/entities/character/attention-pose.js',
  './src/entities/character/studio.html',
  './src/entities/character/studio-ui.css',
  './assets/models/characters/studio-v1.json.gz',
  './assets/models/characters/studio-v1.lod.json.gz',
  './assets/models/characters/shared-body-v1.json.gz', './assets/models/clothing/shared-fit-v1.json.gz',
  './src/entities/character/shared-body.js', './src/entities/character/clothing/shared-fit.js', './src/entities/character/clothing/uniform.js', './src/entities/character/clothing/uniform-fit.js',
  './src/entities/character/face/eyes.js', './src/entities/character/face/expression.js', './src/entities/character/face/runtime.js', './src/entities/character/standing-pose.js',
  './assets/motions/claude-v1/manifest.json', './assets/motions/claude-v1/combat.json',
  './assets/motions/claude-v1/stances.json', './assets/motions/claude-v1/social.json',
  './assets/motions/claude-v1/carry.json', './assets/motions/claude-v1/life.json',
  './assets/motions/claude-v1/reactions.json', './assets/motions/claude-v1/overlays.json', './assets/motions/claude-v1/eastern.json',
  './assets/pwa-icon.svg', './assets/pwa-icon-192.png',
  './assets/pwa-icon-512.png', './assets/ui-icons.svg',
  './styles/seed.css', './styles/tokens.css', './styles/hud.css', './styles/combat-hud.css', './src/ui/combat-hud-effects.js',
  './styles/menus-and-overlays.css', './styles/responsive.css',
  './styles/world-map.css', './styles/skill-workbench.css', './styles/main-menu.css', './styles.css'
];
const OPTIONAL_FILES = new Set([
  './assets/models/skeleton/skeleton_guard.glb', './assets/models/skeleton/skeleton_guard_ivory.glb',
  './assets/models/skeleton/skeleton_low_field.glb', './assets/models/skeleton/skeleton_mid_field.glb', './assets/models/skeleton/skeleton_high_field.glb', './assets/models/weapons/skeleton_soldier_sword.glb',
  './assets/models/weapons/skeleton_archer_bow.glb', './assets/models/weapons/skeleton_mage_staff.glb', './assets/models/weapons/skeleton_king_open_grimoire.glb',
]);
const absolute = path => new URL(path, BASE).href;
self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(SHELL);
    // The install only succeeds once all mandatory local resources are cached.
    // Do NOT activate a partial app shell.
    // Bound concurrent downloads and cache writes; a complete install is
    // still atomic with respect to activation, not an eager download storm.
    const files=[...OFFLINE_FILES,...OPTIONAL_FILES];
    let cursor=0;
    async function cacheNext(){
      while(cursor<files.length){
        const path=files[cursor++],url=absolute(path);
        try{
          const response=await fetch(url,{cache:'no-store'});
          if(!response.ok||response.type==='opaque')throw new Error('Cannot precache '+path+' (HTTP '+response.status+')');
          await cache.put(url,response);
        }catch(error){
          if(!OPTIONAL_FILES.has(path))throw error;
        }
      }
    }
    await Promise.all(Array.from({length:3},()=>cacheNext()));
    // Do not replace a currently running game without the player's consent.
    // For the first registration, the browser automatically activates this worker.
  })());
});
self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith(PREFIX) && k !== SHELL && k !== RUNTIME)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});
self.addEventListener('message', event => {
  if (event.data?.type === 'GET_VERSION') {
    event.ports?.[0]?.postMessage({version: VERSION});
    return;
  }
  if (event.data?.type === 'SKIP_WAITING') {
    event.waitUntil(self.skipWaiting());
  }
});
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !url.href.startsWith(BASE.href)) return;
  if (!['http:','https:'].includes(url.protocol)) return;
  const shirtData=url.pathname.startsWith(new URL('assets/models/clothing/shirt-v1/',BASE).pathname)&&/\/runtime\.(json|\d{2}\.part)$/.test(url.pathname);
  // Recovery requests must reach the network, never fall back to a possibly mixed generation.
  if(shirtData&&url.searchParams.has('shirt-recovery')){
    event.respondWith(fetch(request,{cache:'reload'}));return;
  }
  event.respondWith((async () => {
    try {
      // Bypass the browser HTTP cache, including for navigations, JS and CSS.
      const fresh = await fetch(request, {cache: 'no-store'});
      if (fresh.ok && fresh.type !== 'opaque') {
        try {
          // Persist the newer response before resolving the fetch, so switching
          // offline immediately afterward cannot race an unfinished cache write.
          const cache = await caches.open(RUNTIME);
          await cache.put(request, fresh.clone());
        } catch {
          // Storage quota must not prevent an otherwise healthy online response.
        }
      }
      // A real 404/500 must not be replaced by a hidden stale successful response.
      return fresh;
    } catch (error) {
      const runtime = await caches.open(RUNTIME);
      const shell = await caches.open(SHELL);
      // The loader validates each part against metadata. Keep versioned keys
      // distinct; the unversioned offline install is only a verified fallback.
      const previous = shirtData
        ? await runtime.match(request) || await shell.match(new URL(url.pathname,url.origin).href)
        : await runtime.match(request, {ignoreSearch:true}) || await shell.match(request, {ignoreSearch:true});
      if (previous) return previous;
      if (request.mode === 'navigate') {
        const fallback = await runtime.match(absolute('./index.html'))
          || await shell.match(absolute('./index.html'));
        if (fallback) return fallback;
      }
      return Response.error();
    }
  })());
});
