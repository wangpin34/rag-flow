import { app, BrowserWindow, Menu, shell, type MenuItemConstructorOptions } from 'electron';

const HELP_URL = 'https://github.com/wangpin34/rag-flow';

function openSettings(): void {
  const win = BrowserWindow.getFocusedWindow() ?? BrowserWindow.getAllWindows()[0];
  win?.webContents.send('app:navigate', '/settings');
}

export function setupApplicationMenu(): void {
  const isMac = process.platform === 'darwin';
  const settingsItem: MenuItemConstructorOptions = {
    label: 'Settings…',
    accelerator: 'CmdOrCtrl+,',
    click: openSettings
  };

  app.setAboutPanelOptions({
    applicationName: app.name,
    applicationVersion: app.getVersion(),
    website: HELP_URL
  });

  const template: MenuItemConstructorOptions[] = [
    ...(isMac
      ? [
          {
            label: app.name,
            submenu: [
              { role: 'about' },
              { type: 'separator' },
              settingsItem,
              { type: 'separator' },
              { role: 'services' },
              { type: 'separator' },
              { role: 'hide' },
              { role: 'hideOthers' },
              { role: 'unhide' },
              { type: 'separator' },
              { role: 'quit' }
            ]
          } as MenuItemConstructorOptions
        ]
      : []),
    {
      label: 'File',
      submenu: [...(isMac ? [] : [settingsItem, { type: 'separator' } as const]), isMac ? { role: 'close' } : { role: 'quit' }]
    },
    { role: 'editMenu' },
    { role: 'viewMenu' },
    { role: 'windowMenu' },
    {
      role: 'help',
      submenu: [
        { label: 'RagFlow on GitHub', click: () => shell.openExternal(HELP_URL) },
        ...(isMac ? [] : [{ label: `About ${app.name}`, role: 'about' } as MenuItemConstructorOptions])
      ]
    }
  ];

  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}
