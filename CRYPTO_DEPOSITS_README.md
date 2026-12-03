# Crypto (USDT / USDC) Automatic Deposits Setup

## 1. Environment Variables (`.env` / Vercel)

### Binance API Credentials (READ-ONLY, IP-Whitelisted)
```env
BINANCE_API_KEY="your_read_only_binance_api_key"
BINANCE_API_SECRET="your_read_only_binance_api_secret"
```
> **Security:** Enable **Enable Reading** only. Disable Spot/Margin Trading, Withdrawals, and Internal Transfers, and restrict the key to your server's IP(s).

### Conversion Rate
```env
# 1 USDT = 1 USDC = 1 USD -> INR credit rate
CRYPTO_USD_TO_INR_RATE="90"
```

### Deposit Addresses (fill in your Binance deposit addresses; leave blank to keep a network disabled)
```env
# USDT
CRYPTO_DEPOSIT_USDT_TRC20_ADDRESS="REPLACE_WITH_YOUR_USDT_TRC20_ADDRESS"
CRYPTO_DEPOSIT_USDT_BEP20_ADDRESS="REPLACE_WITH_YOUR_USDT_BEP20_ADDRESS"
CRYPTO_DEPOSIT_USDT_ERC20_ADDRESS="REPLACE_WITH_YOUR_USDT_ERC20_ADDRESS"
CRYPTO_DEPOSIT_USDT_SOL_ADDRESS="REPLACE_WITH_YOUR_USDT_SOL_ADDRESS"
CRYPTO_DEPOSIT_USDT_POLYGON_ADDRESS="REPLACE_WITH_YOUR_USDT_POLYGON_ADDRESS"
CRYPTO_DEPOSIT_USDT_ARBITRUM_ADDRESS="REPLACE_WITH_YOUR_USDT_ARBITRUM_ADDRESS"

# USDC
CRYPTO_DEPOSIT_USDC_BEP20_ADDRESS="REPLACE_WITH_YOUR_USDC_BEP20_ADDRESS"
CRYPTO_DEPOSIT_USDC_ERC20_ADDRESS="REPLACE_WITH_YOUR_USDC_ERC20_ADDRESS"
CRYPTO_DEPOSIT_USDC_SOL_ADDRESS="REPLACE_WITH_YOUR_USDC_SOL_ADDRESS"
CRYPTO_DEPOSIT_USDC_POLYGON_ADDRESS="REPLACE_WITH_YOUR_USDC_POLYGON_ADDRESS"
CRYPTO_DEPOSIT_USDC_ARBITRUM_ADDRESS="REPLACE_WITH_YOUR_USDC_ARBITRUM_ADDRESS"
```

## 2. Database Migration
The SQL migration is located at `prisma/migrations/20261203163500_crypto_deposits/migration.sql` and creates:
- `crypto_invoices` (with partial unique index `crypto_invoices_open_unique_amount` on `(coin, network, pay_amount) WHERE status IN ('awaiting_payment', 'confirming')`)
- `crypto_used_txids` (`PRIMARY KEY (network, txid)`)
- `crypto_payment_attempts` (audit log + DB-backed rate limiting)

## 3. Background Worker
- Integrated into `/api/scheduler/tick` (`runCryptoDepositWorkerTick()`).
- Serverless fallback: `GET /api/crypto/invoices/:id` also re-checks `confirming` invoices at most once every 20 seconds using `SELECT ... FOR UPDATE SKIP LOCKED`.
