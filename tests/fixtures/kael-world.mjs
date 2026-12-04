// Preserve legacy Kael geometry regressions without a production boot mode.

export async function kaelFixtureSource(source){
  const selector='const region = createStarterRegion(SERNBELD);';
  if(!source.includes(selector))throw Error('Legacy fixture insertion point changed');
  return source.replace(selector,'const region = SERNBELD;');
}
export async function installKaelFixture(page){
  await page.route('**/game.js',async route=>{
    const response=await route.fetch();
    const headers={...response.headers()};
    delete headers['content-length'];delete headers['content-encoding'];
    await route.fulfill({status:response.status(),headers,body:await kaelFixtureSource(await response.text())});
  });
}
