import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { require, makeApp, authHeader, chain, jwt } from "./helpers.js";

const bcrypt = require("bcryptjs");
const { User } = require("../config/userschema");
const { Account } = require("../config/bankschema");

const app = makeApp();
const USER_ID = "507f1f77bcf86cd799439011";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("POST /api/v1/user/signup", () => {
  const valid = {
    firstname: "Ada",
    lastname: "Lovelace",
    username: "ada@example.com",
    password: "secret123",
  };

  it("rejects invalid input with 400", async () => {
    const res = await request(app)
      .post("/api/v1/user/signup")
      .send({ ...valid, username: "not-an-email" });

    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Invalid inputs");
  });

  it("rejects a password shorter than 6 characters", async () => {
    const res = await request(app)
      .post("/api/v1/user/signup")
      .send({ ...valid, password: "123" });

    expect(res.status).toBe(400);
  });

  it("rejects a duplicate username", async () => {
    vi.spyOn(User, "findOne").mockResolvedValue({ _id: "existing" });

    const res = await request(app).post("/api/v1/user/signup").send(valid);

    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("User already exists");
  });

  it("creates the user, hashes the password, creates an account and returns a token", async () => {
    vi.spyOn(User, "findOne").mockResolvedValue(null);
    const createUser = vi
      .spyOn(User, "create")
      .mockResolvedValue({ _id: USER_ID });
    const createAccount = vi.spyOn(Account, "create").mockResolvedValue({});

    const res = await request(app).post("/api/v1/user/signup").send(valid);

    expect(res.status).toBe(200);
    expect(res.body.msg).toBe("User created successfully");

    const decoded = jwt.verify(res.body.token, process.env.JWT_SECRET);
    expect(decoded.userId).toBe(USER_ID);

    const saved = createUser.mock.calls[0][0];
    expect(saved.password).not.toBe(valid.password);
    expect(await bcrypt.compare(valid.password, saved.password)).toBe(true);

    const account = createAccount.mock.calls[0][0];
    expect(account.userId).toBe(USER_ID);
    expect(account.balance).toBeGreaterThanOrEqual(1);
    expect(account.balance).toBeLessThanOrEqual(10001);
  });

  it("returns 500 when the database throws", async () => {
    vi.spyOn(User, "findOne").mockRejectedValue(new Error("db down"));

    const res = await request(app).post("/api/v1/user/signup").send(valid);

    expect(res.status).toBe(500);
  });
});

describe("POST /api/v1/user/signin", () => {
  const creds = { username: "ada@example.com", password: "secret123" };

  it("rejects invalid input with 403", async () => {
    const res = await request(app)
      .post("/api/v1/user/signin")
      .send({ username: "bad", password: "x" });

    expect(res.status).toBe(403);
  });

  it("returns 404 when the user does not exist", async () => {
    vi.spyOn(User, "findOne").mockResolvedValue(null);

    const res = await request(app).post("/api/v1/user/signin").send(creds);

    expect(res.status).toBe(404);
  });

  it("returns 404 when the password is wrong", async () => {
    const hash = await bcrypt.hash("different-pass", 4);
    vi.spyOn(User, "findOne").mockResolvedValue({ _id: USER_ID, password: hash });

    const res = await request(app).post("/api/v1/user/signin").send(creds);

    expect(res.status).toBe(404);
  });

  it("returns a valid JWT on success", async () => {
    const hash = await bcrypt.hash(creds.password, 4);
    vi.spyOn(User, "findOne").mockResolvedValue({ _id: USER_ID, password: hash });

    const res = await request(app).post("/api/v1/user/signin").send(creds);

    expect(res.status).toBe(200);
    expect(jwt.verify(res.body.token, process.env.JWT_SECRET).userId).toBe(USER_ID);
  });
});

describe("authentication on protected user routes", () => {
  it.each([
    ["get", "/api/v1/user/me"],
    ["get", "/api/v1/user/bulk"],
    ["put", "/api/v1/user"],
    ["put", "/api/v1/user/pin"],
    ["put", "/api/v1/user/profile-picture"],
  ])("%s %s returns 401 without a token", async (method, url) => {
    const res = await request(app)[method](url);
    expect(res.status).toBe(401);
  });
});

describe("GET /api/v1/user/me", () => {
  it("returns the profile and whether a PIN is configured", async () => {
    vi.spyOn(User, "findById").mockResolvedValue({
      _id: USER_ID,
      firstname: "Ada",
      lastname: "Lovelace",
      username: "ada@example.com",
      paymentPin: "hashed",
    });

    const res = await request(app).get("/api/v1/user/me").set(authHeader(USER_ID));

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      firstname: "Ada",
      username: "ada@example.com",
      pinConfigured: true,
      profilePicture: "",
    });
  });

  it("returns 404 when the user no longer exists", async () => {
    vi.spyOn(User, "findById").mockResolvedValue(null);

    const res = await request(app).get("/api/v1/user/me").set(authHeader(USER_ID));

    expect(res.status).toBe(404);
  });
});

describe("PUT /api/v1/user/pin", () => {
  it("rejects a PIN that is not 4-6 digits", async () => {
    const res = await request(app)
      .put("/api/v1/user/pin")
      .set(authHeader(USER_ID))
      .send({ currentPassword: "secret123", pin: "12" });

    expect(res.status).toBe(400);
  });

  it("returns 401 when the current password is wrong", async () => {
    const hash = await bcrypt.hash("real-password", 4);
    vi.spyOn(User, "findById").mockReturnValue(chain({ password: hash }));

    const res = await request(app)
      .put("/api/v1/user/pin")
      .set(authHeader(USER_ID))
      .send({ currentPassword: "wrong-password", pin: "1234" });

    expect(res.status).toBe(401);
  });

  it("stores a hashed PIN on success", async () => {
    const hash = await bcrypt.hash("real-password", 4);
    vi.spyOn(User, "findById").mockReturnValue(chain({ password: hash }));
    const update = vi.spyOn(User, "updateOne").mockResolvedValue({});

    const res = await request(app)
      .put("/api/v1/user/pin")
      .set(authHeader(USER_ID))
      .send({ currentPassword: "real-password", pin: "1234" });

    expect(res.status).toBe(200);
    const storedPin = update.mock.calls[0][1].$set.paymentPin;
    expect(storedPin).not.toBe("1234");
    expect(await bcrypt.compare("1234", storedPin)).toBe(true);
  });
});

describe("PUT /api/v1/user (update profile)", () => {
  it("returns 400 when changing password without the current one", async () => {
    vi.spyOn(User, "findById").mockResolvedValue({ password: "x" });

    const res = await request(app)
      .put("/api/v1/user")
      .set(authHeader(USER_ID))
      .send({ password: "newpassword" });

    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Current password is required");
  });

  it("returns 400 when there is nothing to update", async () => {
    vi.spyOn(User, "findById").mockResolvedValue({ password: "x" });

    const res = await request(app)
      .put("/api/v1/user")
      .set(authHeader(USER_ID))
      .send({});

    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("No fields to update");
  });

  it("updates the name fields", async () => {
    vi.spyOn(User, "findById").mockResolvedValue({ password: "x" });
    const update = vi.spyOn(User, "updateOne").mockResolvedValue({});

    const res = await request(app)
      .put("/api/v1/user")
      .set(authHeader(USER_ID))
      .send({ firstname: "Grace" });

    expect(res.status).toBe(200);
    expect(update.mock.calls[0][1]).toEqual({ $set: { firstname: "Grace" } });
  });
});

describe("PUT /api/v1/user/profile-picture", () => {
  it("rejects data that is not a base64 image", async () => {
    const res = await request(app)
      .put("/api/v1/user/profile-picture")
      .set(authHeader(USER_ID))
      .send({ profilePicture: "http://evil.example/x.png" });

    expect(res.status).toBe(400);
  });

  it("accepts a small base64 PNG", async () => {
    const update = vi.spyOn(User, "updateOne").mockResolvedValue({});
    const picture = "data:image/png;base64,iVBORw0KGgo=";

    const res = await request(app)
      .put("/api/v1/user/profile-picture")
      .set(authHeader(USER_ID))
      .send({ profilePicture: picture });

    expect(res.status).toBe(200);
    expect(update.mock.calls[0][1].$set.profilePicture).toBe(picture);
  });
});

describe("GET /api/v1/user/recipient/:id", () => {
  it("returns 400 for an invalid ObjectId", async () => {
    const res = await request(app)
      .get("/api/v1/user/recipient/not-an-id")
      .set(authHeader(USER_ID));

    expect(res.status).toBe(400);
  });

  it("returns 404 when the recipient does not exist", async () => {
    vi.spyOn(User, "findById").mockReturnValue(chain(null));

    const res = await request(app)
      .get("/api/v1/user/recipient/507f1f77bcf86cd799439022")
      .set(authHeader(USER_ID));

    expect(res.status).toBe(404);
  });
});

describe("GET /api/v1/user/bulk", () => {
  it("returns users without leaking password hashes", async () => {
    vi.spyOn(User, "find").mockResolvedValue([
      {
        _id: "507f1f77bcf86cd799439022",
        firstname: "Grace",
        lastname: "Hopper",
        username: "grace@example.com",
        password: "SHOULD-NOT-LEAK",
      },
    ]);

    const res = await request(app)
      .get("/api/v1/user/bulk?filter=gra")
      .set(authHeader(USER_ID));

    expect(res.status).toBe(200);
    expect(res.body.users).toHaveLength(1);
    expect(res.body.users[0]).not.toHaveProperty("password");
    expect(res.body.users[0].firstname).toBe("Grace");
  });
});
