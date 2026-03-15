import Conf from 'conf';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

const config = new Conf({
  projectName: 'browser-devtools-cli',
  cwd: join(__dirname, '..', '..', '.config'),
  defaults: {
    defaultLLM: 'claude',
    defaultBrowser: 'chrome',
    defaultPort: '9222',
    autoConnect: true
  }
});

export function getConfig(key) {
  return config.get(key);
}

export function setConfig(key, value) {
  config.set(key, value);
}

export function getAllConfig() {
  return config.store;
}

export function resetConfig() {
  config.clear();
}

export function deleteConfig(key) {
  config.delete(key);
}
