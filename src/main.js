const { app, BrowserWindow, ipcMain, dialog, shell, safeStorage } = require('electron');
const path = require('path');
const fs = require('fs');
const https = require('https');
const http = require('http');
const crypto = require('crypto');
const { PublicClientApplication } = require('@azure/msal-node');
const AdmZip = require('adm-zip');
const { Client } = require('minecraft-launcher-core');

const DATA = path.join(app.getPath('userData'), 'KyxelLauncher');
const INSTANCES = path.join(DATA, 'instances');
const MANIFEST = 'https://piston-meta.mojang.com/mc/game/version_manifest_v2.json';
const MODRINTH = 'https://api.modrinth.com/v2';
const CURSEFORGE = 'https://api.curseforge.com/v1';
const CF_KEY_FILE = path.join(DATA, 'curseforge-key.enc');
const MSAL_CACHE_FILE = path.join(DATA, 'msal-cache.enc');
const MC_SESSION_FILE = path.join(DATA, 'minecraft-session.enc');
const SETTINGS_FILE = path.join(DATA, 'settings.json');
const DEFAULT_CLIENT_ID = '610a58c2-f46a-4373-b24b-957d39bab36f';
let win;
let msalApp = null;
let loginInProgress = false;
let lastAuthDiagnostic = null;
let authStage = 'Preparando autenticación Microsoft';
function recordAuthFailure(error) {
  const message = String(error?.message || error || 'Error desconocido').replace(/Bearer\s+[^\s]+/gi, 'Bearer [oculto]').slice(0, 900);
  lastAuthDiagnostic = { stage: authStage, message, statusCode: error?.statusCode || null, at: new Date().toISOString() };
}

function ensureDirs() { fs.mkdirSync(INSTANCES, { recursive: true }); }
function readSettings() {
  try { return JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')); }
  catch { return { clientId: DEFAULT_CLIENT_ID }; }
}
function writeSettings(value) {
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(SETTINGS_FILE, JSON.stringify(value, null, 2), { mode: 0o600 });
}
function encryptFile(file, value) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El almacenamiento seguro de Windows no está disponible.');
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(file, safeStorage.encryptString(JSON.stringify(value)));
}
function decryptFile(file) {
  if (!safeStorage.isEncryptionAvailable() || !fs.existsSync(file)) return null;
  try { return JSON.parse(safeStorage.decryptString(fs.readFileSync(file))); } catch { return null; }
}
function getMsal() {
  if (msalApp) return msalApp;
  const settings = readSettings();
  if (!settings.clientId) throw new Error('Configura el Microsoft Client ID.');
  const cachePlugin = {
    beforeCacheAccess: async context => {
      if (safeStorage.isEncryptionAvailable() && fs.existsSync(MSAL_CACHE_FILE)) {
        try { context.tokenCache.deserialize(safeStorage.decryptString(fs.readFileSync(MSAL_CACHE_FILE))); } catch { /* cache corrupta: iniciar sesión de nuevo */ }
      }
    },
    afterCacheAccess: async context => {
      if (context.cacheHasChanged && safeStorage.isEncryptionAvailable()) {
        fs.mkdirSync(DATA, { recursive: true });
        fs.writeFileSync(MSAL_CACHE_FILE, safeStorage.encryptString(context.tokenCache.serialize()));
      }
    }
  };
  msalApp = new PublicClientApplication({
    auth: { clientId: settings.clientId, authority: 'https://login.microsoftonline.com/consumers' },
    cache: { cachePlugin }
  });
  return msalApp;
}
function postJson(url, body, headers = {}) {
  return new Promise((resolve, reject) => {
    const data = Buffer.from(JSON.stringify(body));
    const target = new URL(url);
    const req = https.request(target, { method: 'POST', headers: {
      'Content-Type': 'application/json', 'Accept': 'application/json',
      'Content-Length': data.length, 'User-Agent': 'KyxelLauncher/0.3.0', ...headers
    } }, res => {
      let raw = ''; res.setEncoding('utf8'); res.on('data', chunk => raw += chunk);
      res.on('end', () => {
        let parsed; try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = { raw }; }
        if (res.statusCode < 200 || res.statusCode >= 300) {
          const detail = parsed.error_description || parsed.errorMessage || parsed.Message || parsed.message || parsed.error || `HTTP ${res.statusCode}`;
          const err = new Error(String(detail)); err.statusCode = res.statusCode; err.response = parsed; return reject(err);
        }
        resolve(parsed);
      });
    });
    req.setTimeout(30000, () => req.destroy(new Error('Tiempo de espera agotado al contactar el servicio.')));
    req.on('error', reject); req.write(data); req.end();
  });
}
function getJson(url, headers = {}) {
  return new Promise((resolve, reject) => https.get(url, { headers: { 'Accept': 'application/json', 'User-Agent': 'KyxelLauncher/0.3.0', ...headers } }, res => {
    let raw = ''; res.setEncoding('utf8'); res.on('data', chunk => raw += chunk);
    res.on('end', () => {
      let parsed; try { parsed = raw ? JSON.parse(raw) : {}; } catch { parsed = { raw }; }
      if (res.statusCode < 200 || res.statusCode >= 300) {
        const detail = parsed.errorMessage || parsed.error || `HTTP ${res.statusCode}`;
        const err = new Error(String(detail)); err.statusCode = res.statusCode; return reject(err);
      }
      resolve(parsed);
    });
  }).on('error', reject));
}
async function microsoftToMinecraft(msAccessToken) {
  authStage = 'Intercambio con Xbox Live';
  const xbl = await postJson('https://user.auth.xboxlive.com/user/authenticate', {
    Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: `d=${msAccessToken}` },
    RelyingParty: 'http://auth.xboxlive.com', TokenType: 'JWT'
  });
  authStage = 'Validación XSTS de Xbox';
  const xsts = await postJson('https://xsts.auth.xboxlive.com/xsts/authorize', {
    Properties: { SandboxId: 'RETAIL', UserTokens: [xbl.Token] },
    RelyingParty: 'rp://api.minecraftservices.com/', TokenType: 'JWT'
  });
  const uhs = xsts.DisplayClaims?.xui?.[0]?.uhs;
  const xuid = xsts.DisplayClaims?.xui?.[0]?.xid || '';
  if (!uhs || !xsts.Token) throw new Error('Xbox no devolvió una identidad XSTS válida.');
  authStage = 'Intercambio de token con Minecraft Services';
  const mc = await postJson('https://api.minecraftservices.com/authentication/login_with_xbox', {
    identityToken: `XBL3.0 x=${uhs};${xsts.Token}`
  });
  authStage = 'Comprobación de propiedad de Minecraft';
  const entitlements = await getJson('https://api.minecraftservices.com/entitlements/mcstore', { Authorization: `Bearer ${mc.access_token}` });
  const owned = (entitlements.items || []).some(x => ['game_minecraft', 'product_minecraft', 'product_game_pass_pc', 'product_game_pass_ultimate'].includes(x.name));
  if (!owned) throw new Error('La cuenta inició sesión, pero Minecraft Java no aparece como adquirido. Comprueba la cuenta o Game Pass.');
  authStage = 'Obtención del perfil de Minecraft Java';
  const profile = await getJson('https://api.minecraftservices.com/minecraft/profile', { Authorization: `Bearer ${mc.access_token}` });
  if (!profile.id || !profile.name) throw new Error('Minecraft no devolvió un perfil Java. Puede que debas iniciar Minecraft una vez desde el launcher oficial.');
  const clientId = readSettings().clientId;
  return {
    account: { name: profile.name, uuid: profile.id, xuid },
    minecraftToken: mc.access_token,
    expiresAt: Date.now() + (Number(mc.expires_in || 86400) * 1000),
    authorization: {
      access_token: mc.access_token,
      client_token: crypto.randomUUID(),
      uuid: profile.id,
      name: profile.name,
      user_properties: '{}',
      meta: { type: 'msa', demo: false, xuid, clientId }
    }
  };
}
async function interactiveMicrosoftLogin() {
  authStage = 'Preparando autenticación Microsoft';
  if (loginInProgress) throw new Error('Ya hay un inicio de sesión en curso.');
  loginInProgress = true;
  let server;
  try {
    const pca = getMsal();
    const verifier = crypto.randomBytes(32).toString('base64url');
    const challenge = crypto.createHash('sha256').update(verifier).digest('base64url');
    const state = crypto.randomBytes(24).toString('hex');
    let resolveCallback, rejectCallback;
    const callback = new Promise((resolve, reject) => { resolveCallback = resolve; rejectCallback = reject; });
    server = http.createServer((req, res) => {
      const url = new URL(req.url, 'http://localhost');
      if (url.pathname !== '/') { res.writeHead(404); return res.end(); }
      if (url.searchParams.get('state') !== state) { res.writeHead(400); res.end('Estado OAuth no válido. Puedes cerrar esta ventana.'); return rejectCallback(new Error('La respuesta de autenticación no coincide.')); }
      const error = url.searchParams.get('error');
      if (error) { const description = url.searchParams.get('error_description') || error; res.writeHead(400, { 'Content-Type': 'text/html; charset=utf-8' }); res.end('<h2>Inicio de sesión cancelado</h2><p>Ya puedes cerrar esta ventana.</p>'); return rejectCallback(new Error(description)); }
      const code = url.searchParams.get('code');
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
      res.end('<!doctype html><html><meta charset="utf-8"><title>Kyxel Launcher</title><body style="background:#080a12;color:#eafaff;font:18px Arial;text-align:center;padding:60px"><h2>Autorización recibida</h2><p>Kyxel Launcher está verificando Xbox y Minecraft Java. Vuelve a la aplicación.</p></body></html>');
      if (!code) return rejectCallback(new Error('Microsoft no devolvió un código de autorización.'));
      resolveCallback(code);
    });
    await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, 'localhost', resolve); });
    const port = server.address().port;
    const redirectUri = `http://localhost:${port}`;
    authStage = 'Solicitando autorización a Microsoft';
    const authUrl = await pca.getAuthCodeUrl({
      scopes: ['XboxLive.signin', 'offline_access'], redirectUri,
      codeChallenge: challenge, codeChallengeMethod: 'S256', state, prompt: 'select_account'
    });
    authStage = 'Esperando respuesta del navegador';
    await shell.openExternal(authUrl);
    let timeoutTimer;
    const timeout = new Promise((_, reject) => { timeoutTimer = setTimeout(() => reject(new Error('Se agotó el tiempo de inicio de sesión. Inténtalo nuevamente.')), 180000); });
    let code;
    try { code = await Promise.race([callback, timeout]); } finally { clearTimeout(timeoutTimer); }
    authStage = 'Canjeando el código de Microsoft por tokens';
    const token = await pca.acquireTokenByCode({ code, scopes: ['XboxLive.signin', 'offline_access'], redirectUri, codeVerifier: verifier });
    const session = await microsoftToMinecraft(token.accessToken);
    session.microsoftAccount = { username: token.account?.username || '', homeAccountId: token.account?.homeAccountId || '' };
    encryptFile(MC_SESSION_FILE, session);
    lastAuthDiagnostic = null;
    authStage = 'Autenticación completada';
    return { connected: true, account: session.account };
  } catch (error) {
    recordAuthFailure(error);
    throw new Error(`[${lastAuthDiagnostic.stage}] ${lastAuthDiagnostic.message}${lastAuthDiagnostic.statusCode ? ` (HTTP ${lastAuthDiagnostic.statusCode})` : ''}`);
  } finally {
    if (server) try { server.close(); } catch {}
    loginInProgress = false;
  }
}
async function getFreshMinecraftSession() {
  const saved = decryptFile(MC_SESSION_FILE);
  if (!saved) throw new Error('Conecta primero tu cuenta Microsoft.');
  if (saved.expiresAt && saved.expiresAt > Date.now() + 120000) return saved;
  const pca = getMsal();
  const accounts = await pca.getTokenCache().getAllAccounts();
  const wanted = saved.microsoftAccount?.homeAccountId;
  const account = accounts.find(a => a.homeAccountId === wanted) || accounts[0];
  if (!account) throw new Error('La sesión Microsoft expiró. Vuelve a conectar tu cuenta.');
  try {
    const token = await pca.acquireTokenSilent({ account, scopes: ['XboxLive.signin', 'offline_access'] });
    const refreshed = await microsoftToMinecraft(token.accessToken);
    refreshed.microsoftAccount = { username: token.account?.username || '', homeAccountId: token.account?.homeAccountId || '' };
    encryptFile(MC_SESSION_FILE, refreshed);
    return refreshed;
  } catch (e) { throw new Error(`No se pudo renovar la sesión Microsoft: ${e.message}. Vuelve a conectar tu cuenta.`); }
}

function requestJson(url, headers = {}) {
  return new Promise((resolve, reject) => https.get(url, { headers: { 'User-Agent': 'KyxelLauncher/0.2.0 (launcher integration)', ...headers } }, res => {
    if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) return resolve(requestJson(res.headers.location));
    let body = ''; res.setEncoding('utf8'); res.on('data', d => body += d);
    res.on('end', () => { try { resolve(JSON.parse(body)); } catch (e) { reject(e); } });
  }).on('error', reject));
}
function safeName(s) { return String(s).replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80); }
function instancePath(id) { return path.join(INSTANCES, safeName(id)); }


function getCurseForgeKey() {
  try {
    if (!fs.existsSync(CF_KEY_FILE)) return '';
    const encrypted = fs.readFileSync(CF_KEY_FILE);
    return safeStorage.isEncryptionAvailable() ? safeStorage.decryptString(encrypted) : '';
  } catch { return ''; }
}
function saveCurseForgeKey(key) {
  if (!safeStorage.isEncryptionAvailable()) throw new Error('El almacenamiento seguro de Windows no está disponible.');
  fs.mkdirSync(DATA, { recursive: true });
  fs.writeFileSync(CF_KEY_FILE, safeStorage.encryptString(String(key || '').trim()));
}
function cleanText(value, max = 100) { return String(value || '').trim().slice(0, max); }
function ensureInstance(instanceId) {
  const dir = instancePath(instanceId);
  if (!fs.existsSync(path.join(dir, 'kyxel-instance.json'))) throw new Error('La instancia seleccionada no existe. Crea un perfil primero.');
  const meta = JSON.parse(fs.readFileSync(path.join(dir, 'kyxel-instance.json'), 'utf8'));
  return { dir, meta };
}
async function downloadFile(url, target, headers = {}) {
  await new Promise((resolve, reject) => {
    const output = fs.createWriteStream(target);
    const get = (current) => https.get(current, { headers: { 'User-Agent': 'KyxelLauncher/0.2.0', ...headers } }, res => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) { res.resume(); return get(res.headers.location); }
      if (res.statusCode !== 200) { output.close(); fs.rmSync(target, { force: true }); return reject(new Error(`Descarga rechazada (${res.statusCode}).`)); }
      res.pipe(output); output.on('finish', () => output.close(resolve));
    }).on('error', err => { fs.rmSync(target, { force: true }); reject(err); });
    get(url);
  });
}
function safeFileName(name) { return path.basename(String(name || 'mod.jar')).replace(/[^a-zA-Z0-9._ -]/g, '_').slice(0, 150); }

function createWindow() {
  win = new BrowserWindow({ width: 1440, height: 900, minWidth: 1100, minHeight: 700,
    backgroundColor: '#080a12', title: 'Kyxel Launcher',
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, nodeIntegration: false }
  });
  win.loadFile(path.join(__dirname, 'index.html'));
}

app.whenReady().then(() => { ensureDirs(); createWindow(); });
app.on('window-all-closed', () => { if (process.platform !== 'darwin') app.quit(); });

ipcMain.handle('settings:get', async () => {
  const settings = readSettings();
  return { clientId: settings.clientId || DEFAULT_CLIENT_ID, curseForgeConfigured: Boolean(getCurseForgeKey()), secureStorage: safeStorage.isEncryptionAvailable() };
});
ipcMain.handle('settings:set-client-id', async (_e, value) => {
  const clientId = cleanText(value, 100);
  if (!/^[0-9a-fA-F-]{36}$/.test(clientId)) throw new Error('El Client ID no tiene un formato válido.');
  writeSettings({ ...readSettings(), clientId }); msalApp = null;
  return { saved: true };
});
ipcMain.handle('auth:login', async () => interactiveMicrosoftLogin());
ipcMain.handle('auth:status', async () => {
  const session = decryptFile(MC_SESSION_FILE);
  return session ? { connected: true, account: session.account, expiresAt: session.expiresAt, lastError: null } : { connected: false, account: null, lastError: lastAuthDiagnostic };
});
ipcMain.handle('auth:logout', async () => {
  try {
    const pca = getMsal(); const cache = pca.getTokenCache();
    for (const account of await cache.getAllAccounts()) await cache.removeAccount(account);
  } catch {}
  try { fs.rmSync(MC_SESSION_FILE, { force: true }); } catch {}
  try { fs.rmSync(MSAL_CACHE_FILE, { force: true }); } catch {}
  msalApp = null;
  lastAuthDiagnostic = null;
  return { connected: false };
});
ipcMain.handle('services:check', async () => {
  const result = {};
  for (const [name, url] of Object.entries({ modrinth: 'https://api.modrinth.com/v2/tag/game_version', curseforge: 'https://api.curseforge.com/v1/games/432', minecraft: MANIFEST })) {
    try {
      const headers = name === 'curseforge' && getCurseForgeKey() ? { 'x-api-key': getCurseForgeKey() } : {};
      await getJson(url, headers); result[name] = 'online';
    } catch (e) { result[name] = name === 'curseforge' && !getCurseForgeKey() ? 'needs-key' : `error: ${e.message}`; }
  }
  return result;
});

ipcMain.handle('versions:list', async () => {
  const data = await requestJson(MANIFEST);
  return { latest: data.latest, versions: data.versions.map(v => ({ id: v.id, type: v.type, releaseTime: v.releaseTime })) };
});

ipcMain.handle('instance:create', async (_e, payload) => {
  const id = safeName(payload.id || 'minecraft');
  const dir = instancePath(id); fs.mkdirSync(path.join(dir, 'mods'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'kyxel-instance.json'), JSON.stringify({ id, version: payload.version || '', loader: payload.loader || 'vanilla', createdAt: new Date().toISOString() }, null, 2));
  return { id, path: dir };
});

ipcMain.handle('mods:import', async (_e, instanceId) => {
  const result = await dialog.showOpenDialog(win, { title: 'Importar modpack o mods', properties: ['openFile', 'multiSelections'], filters: [ { name: 'Mods y modpacks', extensions: ['jar', 'zip'] } ] });
  if (result.canceled || !result.filePaths.length) return { canceled: true };
  const dir = path.join(instancePath(instanceId), 'mods'); fs.mkdirSync(dir, { recursive: true });
  let copied = 0;
  for (const file of result.filePaths) {
    const ext = path.extname(file).toLowerCase();
    if (ext === '.jar') { fs.copyFileSync(file, path.join(dir, path.basename(file))); copied++; }
    else if (ext === '.zip') {
      const zip = new AdmZip(file);
      const entries = zip.getEntries().filter(x => !x.isDirectory && x.entryName.toLowerCase().endsWith('.jar'));
      for (const entry of entries) {
        const base = path.basename(entry.entryName);
        if (!base || base.startsWith('.')) continue;
        fs.writeFileSync(path.join(dir, base), entry.getData()); copied++;
      }
    }
  }
  return { canceled: false, copied, message: `${copied} archivo(s) .jar importado(s).` };
});

ipcMain.handle('mods:list', async (_e, instanceId) => {
  const dir = path.join(instancePath(instanceId), 'mods'); fs.mkdirSync(dir, { recursive: true });
  return fs.readdirSync(dir).filter(f => f.toLowerCase().endsWith('.jar'));
});

ipcMain.handle('instance:open-folder', async (_e, instanceId) => {
  const dir = instancePath(instanceId); fs.mkdirSync(dir, { recursive: true }); await shell.openPath(dir); return true;
});


ipcMain.handle('curseforge:key-status', async () => ({ configured: Boolean(getCurseForgeKey()) }));
ipcMain.handle('curseforge:set-key', async (_e, key) => {
  const value = cleanText(key, 300);
  if (!value) throw new Error('Introduce una API key válida.');
  saveCurseForgeKey(value);
  return { configured: true };
});
ipcMain.handle('market:search', async (_e, q) => {
  const query = cleanText(q.query, 100);
  const gameVersion = cleanText(q.gameVersion, 20);
  const loader = cleanText(q.loader, 20).toLowerCase();
  const source = q.source === 'curseforge' ? 'curseforge' : 'modrinth';
  if (!query) return [];
  if (source === 'modrinth') {
    const facets = [['project_type:mod']];
    if (gameVersion) facets.push([`versions:${gameVersion}`]);
    if (loader && loader !== 'vanilla') facets.push([`categories:${loader}`]);
    const url = `${MODRINTH}/search?query=${encodeURIComponent(query)}&facets=${encodeURIComponent(JSON.stringify(facets))}&limit=30&index=relevance`;
    const data = await requestJson(url);
    return (data.hits || []).map(x => ({ source, id: x.project_id, title: x.title, description: x.description, author: x.author, downloads: x.downloads, icon: x.icon_url, slug: x.slug, url: `https://modrinth.com/mod/${x.slug}` }));
  }
  const key = getCurseForgeKey();
  if (!key) throw new Error('CurseForge necesita una API key oficial. Configúrala en el botón «API Key».');
  const params = new URLSearchParams({ gameId: '432', classId: '6', searchFilter: query, pageSize: '30', sortField: '2', sortOrder: 'desc' });
  if (gameVersion) params.set('gameVersion', gameVersion);
  if (loader && loader !== 'vanilla') params.set('modLoaderType', loader === 'forge' ? '1' : '4');
  const data = await requestJson(`${CURSEFORGE}/mods/search?${params}`, { 'x-api-key': key, Accept: 'application/json' });
  return (data.data || []).map(x => ({ source, id: String(x.id), title: x.name, description: x.summary, author: (x.authors || []).map(a => a.name).join(', '), downloads: x.downloadCount, icon: x.logo?.url, slug: x.slug, url: x.links?.websiteUrl }));
});
ipcMain.handle('market:install', async (_e, item) => {
  const { dir, meta } = ensureInstance(item.instanceId);
  const modsDir = path.join(dir, 'mods'); fs.mkdirSync(modsDir, { recursive: true });
  let fileUrl = '', fileName = '';
  if (item.source === 'modrinth') {
    const versions = await requestJson(`${MODRINTH}/project/${encodeURIComponent(item.projectId)}/version?game_versions=${encodeURIComponent(JSON.stringify([meta.version]))}&loaders=${encodeURIComponent(JSON.stringify(meta.loader === 'vanilla' ? [] : [meta.loader]))}`);
    const compatible = versions.find(v => (v.files || []).some(f => f.primary)) || versions[0];
    if (!compatible) throw new Error('No se encontró una versión compatible con este perfil. Comprueba la versión de Minecraft y el loader.');
    const file = (compatible.files || []).find(f => f.primary) || compatible.files?.[0];
    if (!file?.url) throw new Error('El proyecto no tiene un archivo descargable.');
    fileUrl = file.url; fileName = file.filename;
  } else {
    const key = getCurseForgeKey();
    if (!key) throw new Error('Configura primero tu API key de CurseForge.');
    const filesData = await requestJson(`${CURSEFORGE}/mods/${encodeURIComponent(item.projectId)}/files?pageSize=50`, { 'x-api-key': key, Accept: 'application/json' });
    const candidates = (filesData.data || []).filter(f => f.isAvailable && f.downloadUrl && (!meta.version || (f.gameVersions || []).includes(meta.version)));
    const selected = candidates.find(f => meta.loader === 'forge' ? (f.gameVersions || []).includes('Forge') : meta.loader === 'fabric' ? (f.gameVersions || []).includes('Fabric') : true) || candidates[0];
    if (!selected) throw new Error('CurseForge no devolvió un archivo compatible disponible para este perfil.');
    fileUrl = selected.downloadUrl; fileName = selected.fileName;
  }
  const target = path.join(modsDir, safeFileName(fileName));
  if (fs.existsSync(target)) return { ok: true, exists: true, fileName: path.basename(target) };
  await downloadFile(fileUrl, target, item.source === 'curseforge' ? { 'x-api-key': getCurseForgeKey() } : {});
  return { ok: true, exists: false, fileName: path.basename(target) };
});

// Uses the Microsoft -> Xbox Live -> XSTS -> Minecraft Services flow. No password is collected.
ipcMain.handle('game:launch', async (_e, config) => {
  try {
    const session = await getFreshMinecraftSession();
    const { dir, meta } = ensureInstance(config.instanceId);
    const version = cleanText(config.version || meta.version, 30);
    if (!version) throw new Error('Selecciona una versión de Minecraft.');
    if (meta.loader === 'forge') throw new Error('La instalación integrada de Forge todavía no está disponible en esta versión.');
    if (meta.loader === 'fabric') throw new Error('La instalación integrada de Fabric todavía no está disponible en esta versión.');
    const launcher = new Client();
    launcher.on('debug', line => win?.webContents.send('game:log', String(line)));
    launcher.on('progress', progress => win?.webContents.send('game:progress', progress));
    launcher.on('data', line => win?.webContents.send('game:log', String(line)));
    launcher.on('close', code => win?.webContents.send('game:closed', code));
    await launcher.launch({ authorization: session.authorization, root: dir,
      version: { number: version, type: 'release' },
      memory: { max: `${Math.max(2, Math.min(16, Number(config.ram) || 4))}G`, min: '2G' } });
    return { ok: true, account: session.account.name };
  } catch (e) { return { ok: false, error: e.message }; }
});
