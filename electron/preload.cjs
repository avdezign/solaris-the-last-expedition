const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('solarisDesktop', {
  platform: process.platform,
  highDetailTier: true,
  saveSlot: (slotId, json) => ipcRenderer.invoke('solaris:saveSlot', slotId, json),
  loadSlot: (slotId) => ipcRenderer.invoke('solaris:loadSlot', slotId),
  listSlots: () => ipcRenderer.invoke('solaris:listSlots'),
});
