import { describe, it, expect, vi } from "vitest";
import { require, jwt, makeToken } from "./helpers.js";

const { authMiddleware } = require("../middlware/authMiddleware");

const mockRes = () => {
  const res = {};
  res.status = vi.fn().mockReturnValue(res);
  res.json = vi.fn().mockReturnValue(res);
  return res;
};

describe("authMiddleware", () => {
  it("returns 401 when the Authorization header is missing", () => {
    const res = mockRes();
    const next = vi.fn();

    authMiddleware({ headers: {} }, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 401 when the header does not start with Bearer", () => {
    const res = mockRes();
    const next = vi.fn();

    authMiddleware({ headers: { authorization: "Basic abc" } }, res, next);

    expect(res.status).toHaveBeenCalledWith(401);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 for a malformed token", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const res = mockRes();
    const next = vi.fn();

    authMiddleware({ headers: { authorization: "Bearer not-a-jwt" } }, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 for a token signed with the wrong secret", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const bad = jwt.sign({ userId: "abc" }, "wrong-secret");
    const res = mockRes();
    const next = vi.fn();

    authMiddleware({ headers: { authorization: `Bearer ${bad}` } }, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("returns 403 when the token has no userId", () => {
    const token = jwt.sign({ foo: "bar" }, process.env.JWT_SECRET);
    const res = mockRes();
    const next = vi.fn();

    authMiddleware({ headers: { authorization: `Bearer ${token}` } }, res, next);

    expect(res.status).toHaveBeenCalledWith(403);
    expect(next).not.toHaveBeenCalled();
  });

  it("sets req.userId and calls next() for a valid token", () => {
    const req = { headers: { authorization: `Bearer ${makeToken("user-1")}` } };
    const res = mockRes();
    const next = vi.fn();

    authMiddleware(req, res, next);

    expect(req.userId).toBe("user-1");
    expect(next).toHaveBeenCalledOnce();
    expect(res.status).not.toHaveBeenCalled();
  });
});
