import { test } from 'node:test';
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { runExpress } from '../api/index.js';

function mockResponse() {
  const res = new EventEmitter();
  res.headersSent = false;
  res.statusCode = 200;
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (body) => {
    res.body = body;
    res.emit('finish');
    return res;
  };
  res.end = () => {
    res.emit('finish');
    return res;
  };
  return res;
}

test('runExpress resolves when the response finishes', async () => {
  const req = {};
  const res = mockResponse();
  const app = (request, response) => {
    response.status(200).json({ ok: true });
  };
  await runExpress(app, req, res);
  assert.deepEqual(res.body, { ok: true });
});

test('runExpress rejects when express passes an error', async () => {
  const req = {};
  const res = mockResponse();
  const boom = new Error('boom');
  const app = (request, response, next) => next(boom);
  await assert.rejects(runExpress(app, req, res), boom);
});

test('runExpress responds 404 when no route handled the request', async () => {
  const req = {};
  const res = mockResponse();
  const app = (request, response, next) => next();
  await runExpress(app, req, res);
  assert.equal(res.statusCode, 404);
  assert.deepEqual(res.body, { error: 'Ikke fundet.', code: 'not_found' });
});