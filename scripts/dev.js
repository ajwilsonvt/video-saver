'use strict';

/*
 * pnpm dev: builds the client, starts the server and opens the browser once it responds.
 * Usage: node scripts/dev.js [--dry-run]
 */
const http = require('http');
const path = require('path');
const { spawn, execFileSync } = require('child_process');

require('../server/src/load-env');
const { loadConfig } = require('../server/src/config');


const port = loadConfig().port;
const url = 'http://localhost:' + port + '/';
const server = path.join(__dirname, '..', 'server', 'index.js');

if (process.argv.indexOf('--dry-run') !== -1) {
    console.log('+ pnpm build');
    console.log('+ node ' + server);
    console.log('+ open ' + url + ' once it responds');
    process.exit(0);
}

execFileSync('pnpm', ['build'], { stdio: 'inherit', shell: process.platform === 'win32' });

const child = spawn(process.execPath, [server], { stdio: 'inherit' });
child.on('exit', (code) => process.exit(code === null ? 1 : code));
['SIGINT', 'SIGTERM'].forEach((signal) => process.on(signal, () => child.kill(signal)));

function openBrowser() {
    const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
    const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
    spawn(command, args, { stdio: 'ignore', detached: true }).on('error', () => {
        console.log('Open ' + url + ' in your browser.');
    }).unref();
}

let attempts = 0;
(function poll() {
    attempts += 1;
    http.get(url, (response) => {
        response.resume();
        openBrowser();
    }).on('error', () => {
        if (attempts < 60) {
            setTimeout(poll, 500);
        }
    });
}());
