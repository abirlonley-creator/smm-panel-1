import test from "node:test";
import assert from "node:assert/strict";
import { Prisma } from "@prisma/client";
import { prisma } from "../src/lib/prisma";
import {
  BinanceApiUnavailableError,
  BinanceDepositRecord,
  setBinanceSpotAdapterForTests,
  clearBinanceSpotCachesForTests,
} from "../src/lib/payments/binance-spot";
import {
  CryptoNetworkConfig,
  setCryptoNetworksForTests,
} from "../src/lib/payments/crypto-config";
import {
  createCryptoInvoice,
  submitAndVerifyTxid,
  creditCryptoInvoiceIdempotent,
} from "../src/lib/payments/crypto-verifier";
import { runCryptoDepositWorkerTick } from "../src/lib/payments/crypto-worker";

const TEST_TRON_ADDR = "TTestBinanceDepositAddress1234567890";
const TEST_EVM_ADDR = "0x1111111111111111111111111111111111111111";

const TEST_NETWORKS: CryptoNetworkConfig[] = [
  {
    coin: "USDT",
    networkKey: "TRC20",
    displayName: "TRON (TRC20)",
    binanceNetworkCode: "TRX",
    candidateCodes: ["TRX", "TRC20"],
    txidFormat: "TRON",
    address: TEST_TRON_ADDR,
    memo: null,
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "1 confirmation",
    enabled: true,
  },
  {
    coin: "USDT",
    networkKey: "BEP20",
    displayName: "BNB Smart Chain (BEP20)",
    binanceNetworkCode: "BSC",
    candidateCodes: ["BSC", "BEP20"],
    txidFormat: "EVM",
    address: TEST_EVM_ADDR,
    memo: null,
    minUsd: 5,
    maxUsd: 5000,
    confirmationsNote: "15 confirmations",
    enabled: true,
  },
];

function makeHex64(seed: string): string {
  return seed.padEnd(64, "a").slice(0, 64);
}

async function createTestUser(suffix: string) {
  return prisma.user.create({
    data: {
      username: `cryptotest_${suffix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      role: "USER",
      status: "ACTIVE",
      walletBalance: 0,
    },
  });
}

async function cleanupUser(userId: string) {
  await prisma.cryptoPaymentAttempt.deleteMany({ where: { userId } });
  await prisma.cryptoUsedTxid.deleteMany({ where: { userId } });
  await prisma.cryptoInvoice.deleteMany({ where: { userId } });
  await prisma.walletTransaction.deleteMany({ where: { userId } });
  await prisma.user.delete({ where: { id: userId } }).catch(() => {});
}

test("Crypto Deposits Full Verification Suite (Mocked Binance API)", async (t) => {
  setCryptoNetworksForTests(TEST_NETWORKS);

  t.afterEach(() => {
    setBinanceSpotAdapterForTests(null);
    clearBinanceSpotCachesForTests();
  });

  await t.test("1. Happy path: verified deposit credits wallet atomically with WalletTransaction", async () => {
    const user = await createTestUser("happy");
    try {
      const { invoice } = await createCryptoInvoice({
        userId: user.id,
        coin: "USDT",
        network: "TRX",
        amountUsd: 10,
      });
      const txid = makeHex64("1111");

      setBinanceSpotAdapterForTests({
        getServerTime: async () => Date.now(),
        getCapitalConfig: async () => [],
        getApiRestrictions: async () => ({ ipRestrict: true }),
        getDepositHistory: async () => [
          {
            id: `dep_happy_${Date.now()}`,
            amount: new Prisma.Decimal(invoice.payAmount).toFixed(4),
            coin: "USDT",
            network: "TRX",
            status: 1,
            address: TEST_TRON_ADDR,
            txId: txid,
            insertTime: invoice.createdAt.getTime() + 5000,
            transferType: 0,
            confirmTimes: "1/1",
          },
        ],
      });

      const res = await submitAndVerifyTxid({
        invoiceId: invoice.id,
        userId: user.id,
        rawTxid: txid,
        ip: "127.0.0.1",
      });

      assert.equal(res.status, "paid");
      assert.equal(res.creditInr, Number(new Prisma.Decimal(invoice.creditInr).toFixed(2)));

      const updatedUser = await prisma.user.findUnique({ where: { id: user.id } });
      assert.equal(updatedUser?.walletBalance, res.newBalance);

      const ledger = await prisma.walletTransaction.findFirst({
        where: { userId: user.id, referenceId: invoice.id },
      });
      assert.ok(ledger);
      assert.equal(ledger.balanceAfter, updatedUser?.walletBalance);
    } finally {
      await cleanupUser(user.id);
    }
  });

  await t.test("2. Pending deposit becomes credited later through background worker", async () => {
    const user = await createTestUser("worker");
    try {
      const { invoice } = await createCryptoInvoice({
        userId: user.id,
        coin: "USDT",
        network: "TRX",
        amountUsd: 12,
      });
      const txid = makeHex64("2222");
      let binanceStatus = 0;

      setBinanceSpotAdapterForTests({
        getServerTime: async () => Date.now(),
        getCapitalConfig: async () => [],
        getApiRestrictions: async () => ({ ipRestrict: true }),
        getDepositHistory: async () => [
          {
            id: `dep_worker_${Date.now()}`,
            amount: new Prisma.Decimal(invoice.payAmount).toFixed(4),
            coin: "USDT",
            network: "TRX",
            status: binanceStatus,
            address: TEST_TRON_ADDR,
            txId: txid,
            insertTime: invoice.createdAt.getTime() + 5000,
            transferType: 0,
            confirmTimes: binanceStatus === 1 ? "1/1" : "0/1",
          },
        ],
      });

      const first = await submitAndVerifyTxid({
        invoiceId: invoice.id,
        userId: user.id,
        rawTxid: txid,
        ip: "127.0.0.2",
      });
      assert.equal(first.status, "confirming");

      // Clear lastCheckedAt so worker picks it up immediately
      await prisma.cryptoInvoice.update({
        where: { id: invoice.id },
        data: { lastCheckedAt: new Date(Date.now() - 60_000) },
      });

      binanceStatus = 1;
      const tick = await runCryptoDepositWorkerTick();
      assert.ok(tick.creditedCount >= 1);

      const finalInv = await prisma.cryptoInvoice.findUnique({ where: { id: invoice.id } });
      assert.equal(finalInv?.status, "paid");
    } finally {
      await cleanupUser(user.id);
    }
  });

  await t.test("3. Same TxID used twice (including concurrent submits) is blocked", async () => {
    const user1 = await createTestUser("race1");
    const user2 = await createTestUser("race2");
    try {
      const { invoice: inv1 } = await createCryptoInvoice({ userId: user1.id, coin: "USDT", network: "TRX", amountUsd: 15 });
      const { invoice: inv2 } = await createCryptoInvoice({ userId: user2.id, coin: "USDT", network: "TRX", amountUsd: 15 });
      const sharedTxid = makeHex64("3333");

      setBinanceSpotAdapterForTests({
        getServerTime: async () => Date.now(),
        getCapitalConfig: async () => [],
        getApiRestrictions: async () => ({ ipRestrict: true }),
        getDepositHistory: async () => [
          {
            id: `dep_race_${Date.now()}`,
            amount: new Prisma.Decimal(inv1.payAmount).toFixed(4),
            coin: "USDT",
            network: "TRX",
            status: 1,
            address: TEST_TRON_ADDR,
            txId: sharedTxid,
            insertTime: inv1.createdAt.getTime() + 5000,
            transferType: 0,
          },
        ],
      });

      // 3a. Two concurrent submits on the same invoice -> only 1 credits, 2nd is blocked
      const [r1, r2] = await Promise.all([
        submitAndVerifyTxid({ invoiceId: inv1.id, userId: user1.id, rawTxid: sharedTxid, ip: "10.0.0.1" }),
        submitAndVerifyTxid({ invoiceId: inv1.id, userId: user1.id, rawTxid: sharedTxid, ip: "10.0.0.2" }),
      ]);

      const paidCount = [r1, r2].filter((r) => r.status === "paid").length;
      assert.equal(paidCount, 1);

      // 3b. Reusing the same TxID on another user's invoice -> blocked as duplicate TxID
      const r3 = await submitAndVerifyTxid({
        invoiceId: inv2.id,
        userId: user2.id,
        rawTxid: sharedTxid,
        ip: "10.0.0.3",
      });
      assert.match(r3.message, /already been used/i);
    } finally {
      await cleanupUser(user1.id);
      await cleanupUser(user2.id);
    }
  });

  await t.test("4. Mismatched amount, wrong network, wrong address, before-creation, and after-expiry are rejected and release TxID", async () => {
    const user = await createTestUser("mismatches");
    try {
      const { invoice } = await createCryptoInvoice({ userId: user.id, coin: "USDT", network: "TRX", amountUsd: 20 });

      const cases: Array<{ name: string; txid: string; rec: Partial<BinanceDepositRecord>; expectedMsg: RegExp }> = [
        {
          name: "different amount",
          txid: makeHex64("4441"),
          rec: { amount: "20.0000" },
          expectedMsg: /Amount mismatch/i,
        },
        {
          name: "wrong network",
          txid: makeHex64("4442"),
          rec: { network: "BSC" },
          expectedMsg: /Network\/coin mismatch/i,
        },
        {
          name: "wrong address",
          txid: makeHex64("4443"),
          rec: { address: "TWrongAddress99999999999999999999999" },
          expectedMsg: /address does not match/i,
        },
        {
          name: "before creation",
          txid: makeHex64("4444"),
          rec: { insertTime: invoice.createdAt.getTime() - 10_000 },
          expectedMsg: /outside this invoice/i,
        },
        {
          name: "after expiry",
          txid: makeHex64("4445"),
          rec: { insertTime: invoice.expiresAt.getTime() + 10_000 },
          expectedMsg: /outside this invoice/i,
        },
      ];

      for (const c of cases) {
        setBinanceSpotAdapterForTests({
          getServerTime: async () => Date.now(),
          getCapitalConfig: async () => [],
          getApiRestrictions: async () => ({ ipRestrict: true }),
          getDepositHistory: async () => [
            {
              id: `dep_${c.name}_${Date.now()}`,
              amount: new Prisma.Decimal(invoice.payAmount).toFixed(4),
              coin: "USDT",
              network: "TRX",
              status: 1,
              address: TEST_TRON_ADDR,
              txId: c.txid,
              insertTime: invoice.createdAt.getTime() + 5000,
              transferType: 0,
              ...c.rec,
            },
          ],
        });

        const res = await submitAndVerifyTxid({
          invoiceId: invoice.id,
          userId: user.id,
          rawTxid: c.txid,
          ip: "127.0.0.9",
        });
        assert.equal(res.status, "rejected", c.name);
        assert.match(res.message, c.expectedMsg, c.name);

        // Ensure TxID claim was released
        const claim = await prisma.cryptoUsedTxid.findUnique({
          where: { network_txid: { network: "TRX", txid: c.txid } },
        });
        assert.equal(claim, null, `TxID claim should be released for ${c.name}`);
      }
    } finally {
      await cleanupUser(user.id);
    }
  });

  await t.test("5. Expired invoice rejects TxID submission and marks expired", async () => {
    const user = await createTestUser("expired");
    try {
      const { invoice } = await createCryptoInvoice({ userId: user.id, coin: "USDT", network: "TRX", amountUsd: 10 });
      await prisma.cryptoInvoice.update({
        where: { id: invoice.id },
        data: { expiresAt: new Date(Date.now() - 1000) },
      });

      const res = await submitAndVerifyTxid({
        invoiceId: invoice.id,
        userId: user.id,
        rawTxid: makeHex64("5555"),
        ip: "127.0.0.5",
      });
      assert.equal(res.status, "expired");
    } finally {
      await cleanupUser(user.id);
    }
  });

  await t.test("6. Binance API downtime sets invoice to confirming (never rejects)", async () => {
    const user = await createTestUser("down");
    try {
      const { invoice } = await createCryptoInvoice({ userId: user.id, coin: "USDT", network: "TRX", amountUsd: 10 });
      setBinanceSpotAdapterForTests({
        getServerTime: async () => Date.now(),
        getCapitalConfig: async () => [],
        getApiRestrictions: async () => ({ ipRestrict: true }),
        getDepositHistory: async () => {
          throw new BinanceApiUnavailableError("Binance 503");
        },
      });

      const res = await submitAndVerifyTxid({
        invoiceId: invoice.id,
        userId: user.id,
        rawTxid: makeHex64("6666"),
        ip: "127.0.0.6",
      });
      assert.equal(res.status, "confirming");
    } finally {
      await cleanupUser(user.id);
    }
  });

  await t.test("7. Double-credit attempt is strictly idempotent", async () => {
    const user = await createTestUser("doublecredit");
    try {
      const { invoice } = await createCryptoInvoice({ userId: user.id, coin: "USDT", network: "TRX", amountUsd: 10 });
      const [c1, c2] = await Promise.all([
        creditCryptoInvoiceIdempotent({ invoiceId: invoice.id, binanceDepositId: `dc_${Date.now()}` }),
        creditCryptoInvoiceIdempotent({ invoiceId: invoice.id, binanceDepositId: `dc_${Date.now()}` }),
      ]);
      const creditedCount = [c1.credited, c2.credited].filter(Boolean).length;
      assert.equal(creditedCount, 1);
      const u = await prisma.user.findUnique({ where: { id: user.id } });
      assert.equal(u?.walletBalance, Number(new Prisma.Decimal(invoice.creditInr).toFixed(2)));
    } finally {
      await cleanupUser(user.id);
    }
  });
});
