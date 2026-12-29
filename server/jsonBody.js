import express from 'express';

/**
 * JSON body parser that works when Vercel (or similar) has already read and parsed the body.
 */
export function jsonBody(options = {}) {
  const builtIn = express.json(options);
  return (req, res, next) => {
    let body;
    try {
      body = req.body;
    } catch (error) {
      error.status = 400;
      error.type = 'entity.parse.failed';
      return next(error);
    }
    if (body === undefined || body === null) {
      return builtIn(req, res, next);
    }
    if (typeof body === 'string') {
      if (!body.trim()) {
        req.body = {};
        return next();
      }
      try {
        req.body = JSON.parse(body);
        return next();
      } catch (error) {
        error.status = 400;
        error.type = 'entity.parse.failed';
        return next(error);
      }
    }
    if (Buffer.isBuffer(body)) {
      if (body.length === 0) {
        req.body = {};
        return next();
      }
      try {
        req.body = JSON.parse(body.toString('utf8'));
        return next();
      } catch (error) {
        error.status = 400;
        error.type = 'entity.parse.failed';
        return next(error);
      }
    }
    if (typeof body === 'object') {
      return next();
    }
    return builtIn(req, res, next);
  };
}