'use strict';
const config = require('../config/env');
const AppError = require('./AppError');

async function post(path, body) {
  let response;
  try {
    response = await fetch(`${config.intelligentTaskEngineUrl}${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(120000),
    });
  } catch {
    throw new AppError(502, 'INTELLIGENT_TASK_ENGINE_UNAVAILABLE', 'Intelligent Task Engine service is unreachable');
  }
  if (!response.ok) {
    const details = await response.json().catch(() => ({}));
    throw new AppError(502, 'INTELLIGENT_TASK_ENGINE_ERROR', details.detail || `Intelligent Task Engine returned ${response.status}`);
  }
  return response.json();
}

module.exports = {
  generateTasks: (body) => post('/ml/requirements/generate-tasks', body),
  estimateDurations: (body) => post('/ml/requirements/estimate-durations', body),
};
