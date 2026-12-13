const { app, BrowserWindow, ipcMain, shell, Menu, session, net } = require('electron');
const path = require('path');
const fs = require('fs');
const { autoUpdater } = require('electron-updater');

let win = null, browser = null;
const MODEL = /\.(stl|3mf|obj|zip|svg|png|jpe?g)$/i;

if (!app.requestSingleInstanceLock()) app.quit();
app.on('second-instance', (e, argv) => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); openArgs(argv); } });

function sendFile(file) {
  try { const d = fs.readFileSync(file); win?.webContents.send('download', { name: path.basename(file), data: d.buffer.slice(d.byteOffset, d.byteOffset + d.byteLength) }); } catch {}
}
function openArgs(argv) { argv.slice(1).filter(a => MODEL.test(a) && fs.existsSync(a)).forEach(sendFile); }

function createWindow() {
  win = new BrowserWindow({
    width: 1440, height: 920, minWidth: 900, minHeight: 600, backgroundColor: '#0f0e17', title: 'قالب',
    icon: path.join(__dirname, 'build/icon.png'), autoHideMenuBar: true,
    webPreferences: { preload: path.join(__dirname, 'preload.js'), contextIsolation: true, sandbox: false },
  });
  win.loadFile(path.join(__dirname, 'app/index.html'));
  win.webContents.setWindowOpenHandler(({ url }) => { openBrowser(url); return { action: 'deny' }; });
  win.webContents.on('will-navigate', (e, url) => { if (!url.startsWith('file://')) { e.preventDefault(); openBrowser(url); } });
  win.webContents.on('did-finish-load', () => openArgs(process.argv));
  win.on('closed', () => { win = null; app.quit(); });
}

// Built-in browser for model sites: anything downloaded there goes straight into the design.
function openBrowser(url) {
  if (/github\.com\/MrMoh1430\/qalib-studio|aistudio\.google\.com/i.test(url)) { shell.openExternal(url); return; }
  if (browser && !browser.isDestroyed()) { browser.loadURL(url); browser.focus(); return; }
  browser = new BrowserWindow({
    width: 1280, height: 860, parent: undefined, title: 'تصاميم من الإنترنت', autoHideMenuBar: true, backgroundColor: '#ffffff',
    icon: path.join(__dirname, 'build/icon.png'),
    webPreferences: { partition: 'persist:sites', contextIsolation: true, sandbox: true },
  });
  browser.webContents.setWindowOpenHandler(() => ({ action: 'allow', overrideBrowserWindowOptions: { autoHideMenuBar: true, webPreferences: { partition: 'persist:sites' } } }));
  browser.loadURL(url);
}

function hookDownloads(ses) {
  ses.on('will-download', (e, item) => {
    const name = item.getFilename();
    const dir = path.join(app.getPath('temp'), 'qalib-downloads');
    fs.mkdirSync(dir, { recursive: true });
    const file = path.join(dir, Date.now() + '-' + name);
    item.setSavePath(file);
    item.once('done', (ev, state) => {
      if (state !== 'completed') return;
      if (MODEL.test(name) || /\.(3mf|stl)$/i.test(file)) { sendFile(file); win?.focus(); }
      else shell.showItemInFolder(file);
    });
  });
}

ipcMain.handle('fetch', async (e, url) => {
  try {
    const r = await net.fetch(url, { redirect: 'follow' });
    if (!r.ok) return { error: 'HTTP ' + r.status };
    const type = r.headers.get('content-type') || '';
    const cd = r.headers.get('content-disposition') || '';
    let name = decodeURIComponent((cd.match(/filename\*?=(?:UTF-8'')?"?([^";]+)/i) || [])[1] || new URL(r.url).pathname.split('/').pop() || 'model');
    if (/text\/html/.test(type)) return { type, name };
    return { type, name, data: await r.arrayBuffer() };
  } catch (err) { return { error: String(err.message || err) }; }
});
ipcMain.on('browse', (e, url) => openBrowser(url));
ipcMain.on('install', () => autoUpdater.quitAndInstall());

app.whenReady().then(() => {
  Menu.setApplicationMenu(null);
  hookDownloads(session.fromPartition('persist:sites'));
  hookDownloads(session.defaultSession);
  createWindow();
  if (app.isPackaged) {
    autoUpdater.autoDownload = true;
    autoUpdater.on('update-downloaded', info => win?.webContents.send('update', { version: info.version }));
    const check = () => autoUpdater.checkForUpdates().catch(() => {});
    check(); setInterval(check, 60 * 60 * 1000);
  }
});
app.on('window-all-closed', () => app.quit());
