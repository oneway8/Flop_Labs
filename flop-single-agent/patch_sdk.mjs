#!/usr/bin/env node
/**
 * Applies the optimisticOpen patch to @flop-labs/sdk/dist/compute-channel/direct-session.js
 * so slow RPC confirmations do not abort before sending inference prompts.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const target = path.join(__dirname, 'node_modules', '@flop-labs', 'sdk', 'dist', 'compute-channel', 'direct-session.js');

if (!fs.existsSync(target)) {
  console.log('[patch_sdk] SDK not found yet, skipping.');
  process.exit(0);
}

let src = fs.readFileSync(target, 'utf8');
if (src.includes('optimisticOpen')) {
  console.log('[patch_sdk] SDK already patched.');
  process.exit(0);
}

src = src.replace(
  '    let channelId;\n    let expectedEnclave;\n    let ackDeadline;',
  '    let channelId;\n    let expectedEnclave;\n    let ackDeadline;\n    // Patched (optimistic open)\n    let optimisticOpen = false;'
);

src = src.replace(
  `        catch (cause) {\n            throw new DirectSessionError("open submission outcome unknown; retain the original intent and reconcile before retrying", preparedId, { cause });\n        }\n        if (options.onPrepared && !u8aEq(opened.channelId, preparedId)) {\n            throw new DirectSessionError("opened channel differs from the persisted intent", preparedId);\n        }\n        channelId = opened.channelId;\n        ackDeadline = opened.ackDeadline;`,
  `        catch (cause) {\n            opened = null;\n            optimisticOpen = true;\n        }\n        if (opened) {\n            if (options.onPrepared && !u8aEq(opened.channelId, preparedId)) {\n                throw new DirectSessionError("opened channel differs from the persisted intent", preparedId);\n            }\n            channelId = opened.channelId;\n            ackDeadline = opened.ackDeadline;\n        }\n        else {\n            channelId = preparedId;\n            ackDeadline = undefined;\n        }`
);

src = src.replace(
  `        let opened;\n        for (;;) {\n            const { block, channel } = await rt.snapshot(channelId);\n            if (!channel)\n                throw new Error("opened channel missing from finalized state");`,
  `        let opened;\n        const optimisticWaitUntil = optimisticOpen ? Date.now() + 300_000 : 0;\n        for (;;) {\n            const { block, channel } = await rt.snapshot(channelId);\n            if (!channel) {\n                if (optimisticOpen && Date.now() < optimisticWaitUntil) {\n                    await rt.pause();\n                    continue;\n                }\n                throw new Error("opened channel missing from finalized state");\n            }\n            if (optimisticOpen && ackDeadline === undefined)\n                ackDeadline = channel.authoredOpenedAt + 600n;`
);

fs.writeFileSync(target, src, 'utf8');
console.log('[patch_sdk] Applied optimisticOpen patch successfully.');
