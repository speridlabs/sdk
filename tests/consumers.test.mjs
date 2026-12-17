import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { test } from 'node:test';
import { serve } from './server.mjs';

const exec = promisify(execFile);
const root = process.env.CONSUMER;
if (!root) throw new Error('Run sdk/test.sh to install the local packages into an isolated consumer.');

for (const [language, command, script] of [
    ['Node', process.execPath, 'consumer.mjs'],
    ['Python', `${root}/venv/bin/python`, 'consumer.py'],
]) {
    test(`${language}: upload, submit once on connection loss, wait, reuse and download`, async (context) => {
        const server = await serve(context);
        const cwd = `${root}/${language}`;
        await mkdir(`${cwd}/scene/back`, { recursive: true });
        const video = Buffer.concat([Buffer.alloc(131072, 65), Buffer.from('B')]);
        await Promise.all([
            writeFile(`${cwd}/video.mp4`, video),
            writeFile(`${cwd}/broken.mp4`, video),
            writeFile(`${cwd}/redirect.jpg`, 'redirect'),
            writeFile(`${cwd}/courtyard.jpg`, 'courtyard'),
            writeFile(`${cwd}/scene/photo.jpg`, 'photo'),
            writeFile(`${cwd}/scene/back/other.JpG`, 'other'),
            writeFile(`${cwd}/unknown.unsupported`, 'unknown'),
            copyFile(new URL(script, import.meta.url), `${cwd}/${script}`),
        ]);
        await exec(command, [script, server.url], {
            cwd,
            timeout: 15000,
            env: { SPERIDLABS_API_KEY: 'test-key' },
        });
        server.verify();
    });
}
