// The store builds made from chrome-extension/. Each folder has its own
// manifest.json, edited by hand; every other file is copied from
// chrome-extension/ by sync-browser-addon.mjs.
export const ADDONS = {
  firefox: {
    dir: 'firefox-addon',
    zip: 'FeatherShot-Firefox-Extension.zip',
    store: 'addons.mozilla.org',
    checkManifest(m) {
      const problems = [];
      if (!m.browser_specific_settings?.gecko?.id) problems.push('manifest.json has no gecko id');
      if (!m.background?.scripts?.length) problems.push('manifest.json needs background.scripts');
      return problems;
    },
  },
  edge: {
    dir: 'edge-addon',
    zip: 'FeatherShot-Edge-Extension.zip',
    store: 'Microsoft Edge Add-ons',
    checkManifest(m) {
      const problems = [];
      if (!m.background?.service_worker) problems.push('manifest.json needs background.service_worker');
      if (m.browser_specific_settings) problems.push('manifest.json must not have browser_specific_settings (Firefox only)');
      return problems;
    },
  },
};

export function getAddon(argv) {
  const name = argv.find((a) => !a.startsWith('--'));
  const addon = ADDONS[name];
  if (!addon) {
    console.error(`usage: node ${process.argv[1]} <${Object.keys(ADDONS).join('|')}> [--check]`);
    process.exit(2);
  }
  return { name, ...addon };
}
