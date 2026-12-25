'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const intelligentTaskEngine = require('../../src/shared/intelligentTaskEngineClient');

test('Intelligent Task Engine client calls the dedicated inference endpoint with JSON', async () => {
  const originalFetch = global.fetch;
  let request;
  global.fetch = async (url, options) => {
    request = { url: String(url), options };
    return new Response(JSON.stringify({ success: true, result: { generated_tasks: [] } }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  };
  try {
    const body = { requirement_id: 'TEST-R01', description: 'A sample requirement.' };
    const result = await intelligentTaskEngine.generateTasks(body);
    assert.match(request.url, /\/ml\/requirements\/generate-tasks$/);
    assert.equal(request.options.method, 'POST');
    assert.deepEqual(JSON.parse(request.options.body), body);
    assert.equal(result.result.generated_tasks.length, 0);
  } finally {
    global.fetch = originalFetch;
  }
});
