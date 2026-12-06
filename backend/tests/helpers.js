import { createRequire } from "node:module";

// Load the CommonJS source with Node's own require so the tests and the routes
// share ONE copy of each module (and one copy of each mongoose model).
export const require = createRequire(import.meta.url);

export const jwt = require("jsonwebtoken");
export const express = require("express");

export const makeToken = (userId = "507f1f77bcf86cd799439011") =>
  jwt.sign({ userId }, process.env.JWT_SECRET);

export const authHeader = (userId) => ({
  Authorization: `Bearer ${makeToken(userId)}`,
});

// Mimics a mongoose query chain: .select().sort().limit().lean() then await
export const chain = (result) => {
  const q = {
    select: () => q,
    sort: () => q,
    limit: () => q,
    lean: () => q,
    then: (res, rej) => Promise.resolve(result).then(res, rej),
  };
  return q;
};

// Express app mounting the real router, without server.js side effects
// (no DB connection, no listen()).
export const makeApp = () => {
  const app = express();
  app.use(express.json());
  app.use("/api/v1", require("../routes/mainRouter"));
  return app;
};
