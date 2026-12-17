const { app, BrowserWindow, ipcMain, Menu } = require('electron');
const path = require('path');
const fs = require('fs');

function getSavesDir() {
  const dir = path.join(app.getPath('userData'), 'saves');
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  return dir;
}

function createWindow() {
  const win = new BrowserWindow({
    width: 1440,
    height: 900,
    minWidth: 1024,
    minHeight: 680,
    title: 'SOLARIS: THE LAST EXPEDITION',
    backgroundColor: '#04070f',
    titleBarStyle: 'hiddenInset',
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
    },
  });

  // Load the self-contained local build — zero internet required
  const htmlPath = path.join(__dirname, '..', 'BUILDS', 'HTML', 'index.html');
  win.loadFile(htmlPath);

  const menu = Menu.buildFromTemplate([
    {
      label: 'SOLARIS',
      submenu: [
        { role: 'about', label: 'About SOLARIS: The Last Expedition' },
        { type: 'separator' },
        { role: 'togglefullscreen' },
        { type: 'separator' },
        { role: 'quit', label: 'Quit SOLARIS' },
      ],
    },
    {
      label: 'View',
      submenu: [
        { role: 'reload' },
        { role: 'togglefullscreen' },
        { role: 'toggleDevTools' },
      ],
    },
  ]);
  Menu.setApplicationMenu(menu);
}

ipcMain.handle('solaris:saveSlot', async (_event, slotId, json) => {
  try {
    const safeId = String(slotId).replace(/[^a-zA-Z0-9_-]/g, '');
    const file = path.join(getSavesDir(), `${safeId}.solaris.json`);
    const backup = path.join(getSavesDir(), `${safeId}.solaris.bak.json`);
    if (fs.existsSync(file)) {
      fs.copyFileSync(file, backup);
    }
    fs.writeFileSync(file, String(json), 'utf8');
    return true;
  } catch {
    return false;
  }
});

ipcMain.handle('solaris:loadSlot', async (_event, slotId) => {
  try {
    const safeId = String(slotId).replace(/[^a-zA-Z0-9_-]/g, '');
    const file = path.join(getSavesDir(), `${safeId}.solaris.json`);
    if (!fs.existsSync(file)) return null;
    return fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
});

ipcMain.handle('solaris:listSlots', async () => {
  try {
    return fs
      .readdirSync(getSavesDir())
      .filter((f) => f.endsWith('.solaris.json') && !f.endsWith('.bak.json'))
      .map((f) => f.replace('.solaris.json', ''));
  } catch {
    return [];
  }
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
