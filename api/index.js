// Vercel serverless entry point. Vercel routes /api/* requests to this Express app.
const serverless = require('serverless-http');
const app = require('../backend/server');
module.exports = serverless(app);
