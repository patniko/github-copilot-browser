// Patch vscode-jsonrpc package.json to add ESM-compatible exports map.
// vscode-jsonrpc@8.x doesn't define "exports", so ESM imports like
// "vscode-jsonrpc/node" (used by @github/copilot-sdk) fail.
import { readFileSync, writeFileSync } from 'fs';
import { join, dirname } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkgPath = join(__dirname, '..', 'node_modules', 'vscode-jsonrpc', 'package.json');

try {
  const pkg = JSON.parse(readFileSync(pkgPath, 'utf8'));
  if (!pkg.exports) {
    pkg.exports = {
      '.': { types: './lib/common/api.d.ts', default: './lib/common/api.js' },
      './node': { node: './lib/node/main.js', types: './lib/node/main.d.ts', default: './lib/node/main.js' },
      './node.js': { node: './lib/node/main.js', types: './lib/node/main.d.ts', default: './lib/node/main.js' },
      './browser': { types: './lib/browser/main.d.ts', browser: './lib/browser/main.js' },
    };
    writeFileSync(pkgPath, JSON.stringify(pkg, null, 2) + '\n', 'utf8');
    console.log('[postinstall] Patched vscode-jsonrpc exports for ESM compatibility');
  }
} catch (e) {
  // Silently ignore if vscode-jsonrpc isn't installed yet
}
