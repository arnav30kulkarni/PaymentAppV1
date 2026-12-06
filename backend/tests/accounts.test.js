import { describe, it, expect, vi, beforeEach } from "vitest";
import request from "supertest";
import { require, makeApp, authHeader, chain } from "./helpers.js";

const bcrypt = require("bcryptjs");
const { User, Transaction } = require("../config/userschema");
const { Account } = require("../config/bankschema");

const app = makeApp();
const SENDER = "507f1f77bcf86cd799439011";
const RECEIVER = "507f1f77bcf86cd799439022";

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("GET /api/v1/account/balance", () => {
  it("requires authentication", async () => {
    const res = await request(app).get("/api/v1/account/balance");
    expect(res.status).toBe(401);
  });

  it("returns the balance of the logged-in user", async () => {
    const find = vi.spyOn(Account, "findOne").mockResolvedValue({ balance: 250.5 });

    const res = await request(app)
      .get("/api/v1/account/balance")
      .set(authHeader(SENDER));

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ balance: 250.5 });
    expect(find).toHaveBeenCalledWith({ userId: SENDER });
  });
});

describe("GET /api/v1/account/recent", () => {
  it("returns recent transactions with counterparty details", async () => {
    vi.spyOn(Transaction, "find").mockReturnValue(
      chain([
        {
          _id: "t1",
          type: "Debit",
          amount: 10,
          balance: 90,
          createdAt: "2026-01-01T00:00:00.000Z",
          counterpartyId: RECEIVER,
        },
      ])
    );
    vi.spyOn(User, "find").mockReturnValue(
      chain([{ _id: RECEIVER, firstname: "Grace", lastname: "Hopper", username: "g@x.com" }])
    );

    const res = await request(app)
      .get("/api/v1/account/recent")
      .set(authHeader(SENDER));

    expect(res.status).toBe(200);
    expect(res.body.transactions).toHaveLength(1);
    expect(res.body.transactions[0]).toMatchObject({
      type: "Debit",
      amount: 10,
      counterparty: { firstname: "Grace" },
    });
  });
});

describe("POST /api/v1/account/transfer", () => {
  const pinHash = bcrypt.hashSync("1234", 4);
  const body = { to: RECEIVER, amount: 50, pin: "1234" };
  const post = (payload = body) =>
    request(app)
      .post("/api/v1/account/transfer")
      .set(authHeader(SENDER))
      .send(payload);

  const mockUserWithPin = () =>
    vi.spyOn(User, "findById").mockReturnValue(chain({ paymentPin: pinHash }));

  it("requires authentication", async () => {
    const res = await request(app).post("/api/v1/account/transfer").send(body);
    expect(res.status).toBe(401);
  });

  it.each([
    ["negative amount", { ...body, amount: -5 }],
    ["zero amount", { ...body, amount: 0 }],
    ["non-numeric amount", { ...body, amount: "abc" }],
    ["invalid recipient id", { ...body, to: "nope" }],
    ["PIN too short", { ...body, pin: "12" }],
    ["missing PIN", { to: RECEIVER, amount: 5 }],
  ])("rejects %s with 400", async (_name, payload) => {
    const res = await post(payload);
    expect(res.status).toBe(400);
  });

  it("returns 403 when the user has not set a PIN", async () => {
    vi.spyOn(User, "findById").mockReturnValue(chain({ paymentPin: "" }));

    const res = await post();

    expect(res.status).toBe(403);
  });

  it("returns 401 for an incorrect PIN", async () => {
    mockUserWithPin();

    const res = await post({ ...body, pin: "9999" });

    expect(res.status).toBe(401);
  });

  it("refuses to transfer to yourself", async () => {
    mockUserWithPin();

    const res = await post({ ...body, to: SENDER });

    expect(res.status).toBe(400);
    expect(res.body.msg).toMatch(/yourself/i);
  });

  it("returns 404 when the recipient account does not exist", async () => {
    mockUserWithPin();
    vi.spyOn(Account, "findOne").mockResolvedValue(null);

    const res = await post();

    expect(res.status).toBe(404);
  });

  it("returns 400 on insufficient balance and moves no money", async () => {
    mockUserWithPin();
    vi.spyOn(Account, "findOne").mockResolvedValue({ balance: 10 });
    const update = vi.spyOn(Account, "findOneAndUpdate").mockResolvedValue(null);
    const insert = vi.spyOn(Transaction, "insertMany");

    const res = await post();

    expect(res.status).toBe(400);
    expect(res.body.msg).toBe("Insufficient Balance");
    expect(update).toHaveBeenCalledTimes(1); // only the (failed) debit attempt
    expect(insert).not.toHaveBeenCalled();
  });

  it("debits the sender, credits the receiver and records two transactions", async () => {
    mockUserWithPin();
    vi.spyOn(Account, "findOne").mockResolvedValue({ balance: 100 });
    const update = vi
      .spyOn(Account, "findOneAndUpdate")
      .mockResolvedValueOnce({ balance: 450 }) // sender after debit
      .mockResolvedValueOnce({ balance: 150 }); // receiver after credit
    const insert = vi.spyOn(Transaction, "insertMany").mockResolvedValue([]);

    const res = await post();

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ msg: "Transfer successful!", amount: 50, to: RECEIVER });

    // debit uses an atomic balance check; credit increments the receiver
    expect(update.mock.calls[0][0]).toEqual({ userId: SENDER, balance: { $gte: 50 } });
    expect(update.mock.calls[0][1]).toEqual({ $inc: { balance: -50 } });
    expect(update.mock.calls[1][0]).toEqual({ userId: RECEIVER });
    expect(update.mock.calls[1][1]).toEqual({ $inc: { balance: 50 } });

    const [debit, credit] = insert.mock.calls[0][0];
    expect(debit).toMatchObject({ userId: SENDER, type: "Debit", amount: 50, counterpartyId: RECEIVER });
    expect(credit).toMatchObject({ userId: RECEIVER, type: "Credit", amount: 50, counterpartyId: SENDER });
    expect(debit.transferId).toBe(credit.transferId);
  });

  it("refunds the sender if crediting the receiver fails", async () => {
    mockUserWithPin();
    vi.spyOn(Account, "findOne").mockResolvedValue({ balance: 100 });
    vi.spyOn(Account, "findOneAndUpdate")
      .mockResolvedValueOnce({ balance: 450 })
      .mockResolvedValueOnce(null); // receiver vanished
    const refund = vi.spyOn(Account, "updateOne").mockResolvedValue({});

    const res = await post();

    expect(res.status).toBe(500);
    expect(refund).toHaveBeenCalledWith({ userId: SENDER }, { $inc: { balance: 50 } });
  });

  it("rolls both balances back if recording transactions fails", async () => {
    mockUserWithPin();
    vi.spyOn(Account, "findOne").mockResolvedValue({ balance: 100 });
    vi.spyOn(Account, "findOneAndUpdate")
      .mockResolvedValueOnce({ balance: 450 })
      .mockResolvedValueOnce({ balance: 150 });
    vi.spyOn(Transaction, "insertMany").mockRejectedValue(new Error("write failed"));
    const rollback = vi.spyOn(Account, "updateOne").mockResolvedValue({});

    const res = await post();

    expect(res.status).toBe(500);
    expect(rollback).toHaveBeenCalledWith({ userId: SENDER }, { $inc: { balance: 50 } });
    expect(rollback).toHaveBeenCalledWith({ userId: RECEIVER }, { $inc: { balance: -50 } });
  });
});
