import { spawn } from 'child_process';
import { platform } from 'os';
import { existsSync } from 'fs';

const BROWSER_PATHS = {
  darwin: {
    chrome: [
      '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
      '/Applications/Google Chrome Canary.app/Contents/MacOS/Google Chrome Canary'
    ],
    edge: [
      '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge'
    ],
    brave: [
      '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser'
    ],
    firefox: [
      '/Applications/Firefox.app/Contents/MacOS/firefox'
    ]
  },
  win32: {
    chrome: [
      'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
      'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
      process.env.LOCALAPPDATA + '\\Google\\Chrome\\Application\\chrome.exe'
    ],
    edge: [
      'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
      'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
    ],
    brave: [
      'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
      process.env.LOCALAPPDATA + '\\BraveSoftware\\Brave-Browser\\Application\\brave.exe'
    ],
    firefox: [
      'C:\\Program Files\\Mozilla Firefox\\firefox.exe',
      'C:\\Program Files (x86)\\Mozilla Firefox\\firefox.exe'
    ]
  },
  linux: {
    chrome: [
      '/usr/bin/google-chrome',
      '/usr/bin/google-chrome-stable',
      '/usr/bin/chromium',
      '/usr/bin/chromium-browser'
    ],
    edge: [
      '/usr/bin/microsoft-edge',
      '/usr/bin/microsoft-edge-stable'
    ],
    brave: [
      '/usr/bin/brave-browser',
      '/usr/bin/brave'
    ],
    firefox: [
      '/usr/bin/firefox'
    ]
  }
};

export async function findBrowser(browser) {
  const os = platform();
  const paths = BROWSER_PATHS[os]?.[browser] || [];
  
  for (const path of paths) {
    if (existsSync(path)) {
      return path;
    }
  }
  
  return null;
}

export async function getAvailableBrowsers() {
  const os = platform();
  const available = [];
  
  for (const [name, paths] of Object.entries(BROWSER_PATHS[os] || {})) {
    for (const path of paths) {
      if (existsSync(path)) {
        available.push({ name, path });
        break;
      }
    }
  }
  
  return available;
}

export async function launchBrowser(browser, port = 9222, url = 'about:blank') {
  let browserPath;
  let browserName = browser;
  
  if (!browser) {
    // Auto-detect first available browser
    const available = await getAvailableBrowsers();
    if (available.length === 0) {
      throw new Error('No supported browser found. Install Chrome, Edge, or Brave.');
    }
    browserPath = available[0].path;
    browserName = available[0].name;
  } else {
    browserPath = await findBrowser(browser);
    if (!browserPath) {
      throw new Error(`${browser} not found on this system`);
    }
  }

  const args = [];

  // Common Chrome/Chromium flags
  if (browserName !== 'firefox') {
    args.push(
      `--remote-debugging-port=${port}`,
      '--no-first-run',
      '--no-default-browser-check',
      `--user-data-dir=/tmp/browser-devtools-cli-${Date.now()}`
    );
  } else {
    // Firefox uses different flags
    args.push(
      '--start-debugger-server',
      `${port}`
    );
  }

  // Add URL
  args.push(url);

  return new Promise((resolve, reject) => {
    const child = spawn(browserPath, args, {
      detached: true,
      stdio: 'ignore'
    });

    child.unref();

    child.on('error', (error) => {
      reject(new Error(`Failed to launch ${browser}: ${error.message}`));
    });

    // Give browser time to start
    setTimeout(() => {
      resolve({ child, port, browser: browserName });
    }, 1500);
  });
}

export function getBrowserFlags(browser, port) {
  if (browser === 'firefox') {
    return `--start-debugger-server ${port}`;
  }
  
  return `--remote-debugging-port=${port}`;
}
