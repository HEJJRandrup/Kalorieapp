import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { jsonBody } from '../server/jsonBody.js';

function listen(app) {
  return new Promise((resolve) => {
    const server = app.listen(0, () => {
      resolve({ server, port: server.address().port });
    });
  });
}

test('jsonBody uses an already-parsed object body', async () => {
  const app = express();
  app.post(
    '/echo',
    (req, res, next) => {
      req.body = { name: 'Mette', dailyCalorieGoal: 2100 };
      next();
    },
    jsonBody(),
    (req, res) => {
      res.json(req.body);
    },
  );
  const { server, port } = await listen(app);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/echo`, { method: 'POST' });
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { name: 'Mette', dailyCalorieGoal: 2100 });
  } finally {
    server.close();
  }
});

test('jsonBody maps thrown req.body getter to parse failure', () => {
  const middleware = jsonBody();
  const req = {};
  Object.defineProperty(req, 'body', {
    get() {
      throw new SyntaxError('Unexpected token');
    },
    configurable: true,
  });
  let passed;
  middleware(req, {}, (error) => {
    passed = error;
  });
  assert.equal(passed?.status, 400);
  assert.equal(passed?.type, 'entity.parse.failed');
});

test('jsonBody parses a JSON string body', async () => {
  const app = express();
  app.post(
    '/echo',
    (req, res, next) => {
      req.body = JSON.stringify({ checked: true });
      next();
    },
    jsonBody(),
    (req, res) => {
      res.json(req.body);
    },
  );
  const { server, port } = await listen(app);
  try {
    const response = await fetch(`http://127.0.0.1:${port}/echo`, { method: 'POST' });
    assert.deepEqual(await response.json(), { checked: true });
  } finally {
    server.close();
  }
});