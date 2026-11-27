'use strict';
// MCP protocol tests against the real server process (stdio, one JSON per line).
//
// T1 handshake advertises exactly one statusline entrypoint
//   GOAL: Codex only offers the provider if tools/list has one tool whose
//         _meta["openai/ui"].entrypoints contains {type:"statusline", resourceUri},
//         and resources/read on that URI returns one application/json text
//         resource holding a UI tree. A wrong key or URI mismatch = provider
//         missing from /statusline or an error that stops polling.
//   NEGATIVE CONTROL: change the entrypoint type "statusline" to "footer" in
//         server/statusline.js TOOL -> fails.
//
// T2 errors and notifications never kill the server
//   GOAL: an unknown method gets a JSON-RPC error, a notification gets no
//         reply, a garbage line gets a parse error, and the process still
//         answers the next request (a crash would blank the footer).
//   NEGATIVE CONTROL: in respond() make the default branch `process.exit(1)`
//         instead of throwing -> fails.
const test = require('node:test');
const assert = require('node:assert');
const { REAL_SNAPSHOT, readRequest, spawnServer } = require('./helpers');

test('T1 handshake advertises exactly one statusline entrypoint and read returns a tree', async () => {
  const s = spawnServer();
  try {
    const init = await s.send({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 'test', version: '0' } } });
    assert.ok(init.result.capabilities.tools && init.result.capabilities.resources, 'tools + resources capabilities');
    assert.strictEqual(init.result.serverInfo.name, 'oh-my-status');
    s.notify({ jsonrpc: '2.0', method: 'notifications/initialized' });

    const list = await s.send({ jsonrpc: '2.0', id: 2, method: 'tools/list' });
    const entries = list.result.tools.flatMap((t) => ((t._meta && t._meta['openai/ui'] && t._meta['openai/ui'].entrypoints) || [])
      .filter((e) => e.type === 'statusline'));
    assert.strictEqual(entries.length, 1, 'exactly one statusline entrypoint');
    const uri = entries[0].resourceUri;
    assert.match(uri, /^ui:\/\//);

    const resources = await s.send({ jsonrpc: '2.0', id: 3, method: 'resources/list' });
    assert.ok(resources.result.resources.some((r) => r.uri === uri));
    const templates = await s.send({ jsonrpc: '2.0', id: 4, method: 'resources/templates/list' });
    assert.deepStrictEqual(templates.result.resourceTemplates, []);
    const ping = await s.send({ jsonrpc: '2.0', id: 5, method: 'ping' });
    assert.deepStrictEqual(ping.result, {});
    const call = await s.send({ jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: list.result.tools[0].name, arguments: {} } });
    assert.strictEqual(call.result.content[0].type, 'text');

    const read = await s.send(readRequest(7, REAL_SNAPSHOT, uri));
    assert.ok(read.result, `read must succeed: ${JSON.stringify(read.error)}`);
    assert.strictEqual(read.result.contents.length, 1);
    const c = read.result.contents[0];
    assert.strictEqual(c.uri, uri);
    assert.strictEqual(c.mimeType, 'application/json');
    const tree = JSON.parse(c.text);
    assert.ok(tree && (typeof tree === 'string' || typeof tree.type === 'string'));
  } finally { await s.close(); }
});

test('T2 unknown method, notification and garbage do not kill the server', async () => {
  const s = spawnServer();
  try {
    const bad = await s.send({ jsonrpc: '2.0', id: 1, method: 'no/such/method' });
    assert.ok(!bad.crashed, `server exited (code ${bad.exitCode}) on an unknown method`);
    assert.strictEqual(bad.error.code, -32601);
    s.notify({ jsonrpc: '2.0', method: 'notifications/whatever' });   // must not produce a reply
    const garbage = await s.sendRaw('{not json');
    assert.strictEqual(garbage.error.code, -32700);
    const badUri = await s.send(readRequest(2, {}, 'ui://other/footer'));
    assert.ok(badUri.error);
    const ping = await s.send({ jsonrpc: '2.0', id: 3, method: 'ping' });
    assert.strictEqual(ping.id, 3, 'the reply after the notification belongs to the ping');
    assert.deepStrictEqual(ping.result, {});
    assert.strictEqual(s.child.exitCode, null, 'process still running');
  } finally { await s.close(); }
});
