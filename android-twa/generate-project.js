const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const Color = require('color');
const { TwaManifest, TwaGenerator, ConsoleLog } = require('@bubblewrap/core');

async function run() {
  const manifestJsonPath = path.resolve(__dirname, '../web/public/manifest.json');
  const webManifest = JSON.parse(fs.readFileSync(manifestJsonPath, 'utf8'));
  const webManifestUrl = new URL('https://www.dailydiary-mzm.com/manifest.json');

  const twaManifest = TwaManifest.fromWebManifestJson(webManifestUrl, webManifest);

  // Apply user-specified overrides
  twaManifest.packageId = 'com.mzm.dailydiary';
  twaManifest.host = 'www.dailydiary-mzm.com';
  twaManifest.name = 'MZM Daily Diary';
  twaManifest.launcherName = 'DailyDiary MZM';
  twaManifest.themeColor = new Color('#0B1B3A');
  twaManifest.navigationColor = new Color('#0B1B3A');
  twaManifest.backgroundColor = new Color('#0B1B3A');
  twaManifest.startUrl = '/';
  twaManifest.iconUrl = 'https://www.dailydiary-mzm.com/icons/icon-512.png';
  twaManifest.maskableIconUrl = 'https://www.dailydiary-mzm.com/icons/icon-512-maskable.png';
  twaManifest.appVersionCode = 1;
  twaManifest.appVersionName = '1.0.0';
  twaManifest.signingKey = {
    path: path.resolve(__dirname, './android.keystore'),
    alias: 'android'
  };

  const targetDirectory = __dirname;
  const manifestPath = path.join(targetDirectory, 'twa-manifest.json');
  await twaManifest.saveToFile(manifestPath);

  // Checksum
  const checksum = crypto.createHash('sha1').update(fs.readFileSync(manifestPath)).digest('hex');
  fs.writeFileSync(path.join(targetDirectory, 'manifest-checksum.txt'), checksum);

  console.log('twa-manifest.json and checksum generated successfully.');

  // Generate TWA Gradle Project
  const twaGenerator = new TwaGenerator();
  const log = new ConsoleLog('TWA-Generator');
  await twaGenerator.createTwaProject(targetDirectory, twaManifest, log);

  console.log('Android TWA project created successfully in:', targetDirectory);
}

run().catch((err) => {
  console.error('Error creating project:', err);
  process.exit(1);
});
