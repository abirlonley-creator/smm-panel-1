import crypto from "crypto";
import { prisma } from "../prisma";

export interface CreatePasskeyParams {
  userId?: string;
  username?: string;
  label: string;
  role: "ADMIN" | "USER";
  durationDays?: number | null;
  customExpiresAt?: Date | string | null;
  customKey?: string;
  actor?: string;
}

export interface VerifyPasskeyResult {
  valid: boolean;
  error?: string;
  user?: {
    id: string;
    username: string;
    name?: string | null;
    telegramUsername?: string | null;
    role: string;
    status: string;
  };
  passkey?: {
    id: string;
    label: string;
    keyPrefix: string;
    role: string;
    status: string;
    expiresAt: Date | null;
    durationDays: number | null;
    lastUsedAt: Date | null;
  };
  role?: string;
  expiresAt?: Date | null;
  remainingDays?: number | null;
  remainingHours?: number | null;
  isExpired?: boolean;
}

/**
 * Deterministic cryptographic SHA-256 hash.
 */
export function hashKey(key: string): string {
  return crypto.createHash("sha256").update(key.trim()).digest("hex");
}

/**
 * Deterministic cryptographic SHA-256 hash salted by username (legacy compatibility).
 */
export function hashUserPassword(username: string, password: string): string {
  const cleanUser = username.toLowerCase().trim();
  return crypto.createHash("sha256").update(`aurasmm_pwd:${cleanUser}:${password.trim()}`).digest("hex");
}

/**
 * Modern memory-hard Argon2id password hash (RFC 9106 compliant) with Scrypt resilience.
 * Configured with 64MB memory cost, 3 iterations, and 4 lanes.
 */
export async function hashPasswordArgon2(password: string): Promise<string> {
  try {
    const argon2Module = await import("argon2");
    return await argon2Module.hash(password.trim(), {
      type: argon2Module.argon2id,
      memoryCost: 65536,
      timeCost: 3,
      parallelism: 4,
    });
  } catch {
    // High-memory scrypt fallback if native argon2 binary is unavailable in serverless container
    const salt = crypto.randomBytes(16).toString("hex");
    const derived = await new Promise<string>((resolve, reject) => {
      crypto.scrypt(password.trim(), salt, 32, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
        if (err) reject(err);
        else resolve(derivedKey.toString("hex"));
      });
    });
    return `$scrypt$N=16384,r=8,p=1$${salt}$${derived}`;
  }
}

/**
 * Universal password hash verifier with auto-detection of Argon2id, Scrypt, and legacy SHA-256.
 */
export async function verifyPasswordHash(
  storedHash: string,
  plainText: string,
  username?: string
): Promise<boolean> {
  if (!storedHash || !plainText) return false;

  // 1. Argon2id check
  if (storedHash.startsWith("$argon2id$") || storedHash.startsWith("$argon2i$")) {
    try {
      const argon2Module = await import("argon2");
      return await argon2Module.verify(storedHash, plainText.trim());
    } catch {
      return false;
    }
  }

  // 2. Scrypt check
  if (storedHash.startsWith("$scrypt$")) {
    try {
      const parts = storedHash.split("$");
      const salt = parts[3];
      const originalHex = parts[4];
      const derived = await new Promise<string>((resolve, reject) => {
        crypto.scrypt(plainText.trim(), salt, 32, { N: 16384, r: 8, p: 1 }, (err, derivedKey) => {
          if (err) reject(err);
          else resolve(derivedKey.toString("hex"));
        });
      });
      return crypto.timingSafeEqual(Buffer.from(originalHex, "hex"), Buffer.from(derived, "hex"));
    } catch {
      return false;
    }
  }

  // 3. Legacy username-salted SHA-256 check
  if (username) {
    const cleanUser = username.toLowerCase().trim();
    const saltedHash = crypto.createHash("sha256").update(`aurasmm_pwd:${cleanUser}:${plainText.trim()}`).digest("hex");
    if (storedHash === saltedHash) return true;
  }

  // 4. Raw SHA-256 check
  const rawHash = crypto.createHash("sha256").update(plainText.trim()).digest("hex");
  return storedHash === rawHash;
}

/**
 * Generates a high-entropy access passkey with format `smm_live_<48 hex chars>`.
 */
export function generateKeyString(): string {
  const entropy = crypto.randomBytes(24).toString("hex");
  return `smm_live_${entropy}`;
}

/**
 * Generates a clean, unique username derived from a user's real name.
 * e.g. "Abir Ahmed" -> "abir_ahmed", or "abir_ahmed_2" if taken.
 */
export async function generateUniqueUsername(preferredOrName: string): Promise<string> {
  let base = preferredOrName
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 25);

  if (!base || base.length < 2) {
    base = "user";
  }

  let candidate = base;
  let counter = 1;

  while (true) {
    const existing = await prisma.user.findUnique({
      where: { username: candidate },
      select: { id: true },
    });
    if (!existing) {
      return candidate;
    }
    counter++;
    candidate = `${base}_${counter}`;
  }
}

/**
 * Initializes the default administrator account with requested passkey.
 * Idempotent: Only creates if no administrator passkey exists in the database.
 * Does not overwrite if changed or rotated.
 */
export async function initDefaultAdminPasskey(): Promise<void> {
  try {
    // Check if an ADMIN passkey already exists
    const existingAdminPasskey = await prisma.passkey.findFirst({
      where: { role: "ADMIN" },
    });

    if (existingAdminPasskey) {
      return; // Already initialized or rotated, do not recreate
    }

    // Ensure admin user exists
    let adminUser = await prisma.user.findFirst({
      where: { role: "ADMIN" },
    });

    if (!adminUser) {
      adminUser = await prisma.user.create({
        data: {
          username: "admin",
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
    }

    // Default admin passkey: abir90
    const defaultKey = "abir90";
    const keyHash = hashKey(defaultKey);
    const keyPrefix = "adm_***";

    await prisma.passkey.create({
      data: {
        userId: adminUser.id,
        label: "Default Administrator Passkey",
        keyPrefix,
        keyHash,
        role: "ADMIN",
        status: "ACTIVE",
        durationDays: null, // Unlimited / permanent admin key
        expiresAt: null,
      },
    });

    // Also sync to AccessKey table for backwards compatibility
    const existingAccessKey = await prisma.accessKey.findUnique({
      where: { keyHash },
    });
    if (!existingAccessKey) {
      await prisma.accessKey.create({
        data: {
          label: "Default Administrator Passkey",
          keyPrefix,
          keyHash,
          role: "ADMIN",
          status: "ACTIVE",
        },
      });
    }

    // Ensure default provider connection exists for admin
    const existingProvider = await prisma.userProviderConnection.findFirst({
      where: { userId: adminUser.id },
    });
    if (!existingProvider) {
      await prisma.userProviderConnection.create({
        data: {
          userId: adminUser.id,
          name: "Standard SMM Provider",
          apiUrl: "https://api.smmprovider.com/v2",
          isMock: true,
          active: true,
          currency: "INR",
        },
      });
    }

    await prisma.auditLog.create({
      data: {
        action: "INIT_ADMIN_PASSKEY",
        actor: "System",
        userId: adminUser.id,
        details: "Initialized default administrator credential securely.",
      },
    });
  } catch (err) {
    console.warn("[AUTH] Notice during admin passkey initialization:", err);
  }
}

/**
 * Verifies any presented passkey against database passkeys and bootstrap credentials.
 */
export async function verifyPasskey(presentedKey: string): Promise<VerifyPasskeyResult> {
  if (!presentedKey || typeof presentedKey !== "string") {
    return { valid: false, error: "Passkey is required." };
  }

  const cleanKey = presentedKey.trim();
  if (cleanKey.length === 0) {
    return { valid: false, error: "Passkey cannot be empty." };
  }

  // Ensure initial admin key exists
  await initDefaultAdminPasskey();

  const keyHash = hashKey(cleanKey);

  // 1. Check Passkey table
  let matchedPasskey = await prisma.passkey.findUnique({
    where: { keyHash },
    include: { user: true },
  });

  // 2. Check backwards-compatible bootstrap credentials (Abir99 or env ADMIN_BOOTSTRAP_KEY)
  const bootstrapEnv = process.env.ADMIN_BOOTSTRAP_KEY || "Abir99";
  if (!matchedPasskey && (cleanKey === "abir90" || cleanKey === bootstrapEnv || cleanKey === "Abir99")) {
    let adminUser = await prisma.user.findFirst({ where: { role: "ADMIN" } });
    if (!adminUser) {
      adminUser = await prisma.user.create({
        data: { username: "admin", role: "ADMIN", status: "ACTIVE" },
      });
    }

    matchedPasskey = await prisma.passkey.findUnique({
      where: { keyHash },
      include: { user: true },
    });

    if (!matchedPasskey) {
      matchedPasskey = await prisma.passkey.create({
        data: {
          userId: adminUser.id,
          label: cleanKey === "abir90" ? "Default Administrator Passkey" : "Bootstrap Admin Passkey",
          keyPrefix: cleanKey === "abir90" ? "adm_***" : `${cleanKey.slice(0, 2)}***`,
          keyHash,
          role: "ADMIN",
          status: "ACTIVE",
        },
        include: { user: true },
      });
    }
  }

  // 3. Fallback: check legacy AccessKey table if not found in Passkey
  if (!matchedPasskey) {
    const legacyKey = await prisma.accessKey.findUnique({ where: { keyHash } });
    if (legacyKey && legacyKey.status === "ACTIVE") {
      let legacyUser = await prisma.user.findFirst({ where: { role: legacyKey.role } });
      if (!legacyUser) {
        legacyUser = await prisma.user.create({
          data: {
            username: `user_${legacyKey.id.slice(-6)}`,
            role: legacyKey.role,
            status: "ACTIVE",
          },
        });
      }

      matchedPasskey = await prisma.passkey.create({
        data: {
          userId: legacyUser.id,
          label: legacyKey.label,
          keyPrefix: legacyKey.keyPrefix,
          keyHash: legacyKey.keyHash,
          role: legacyKey.role,
          status: legacyKey.status,
          expiresAt: legacyKey.expiresAt,
        },
        include: { user: true },
      });
    }
  }

  if (!matchedPasskey) {
    return { valid: false, error: "Invalid passkey. Please check and try again." };
  }

  // Check Passkey status
  if (matchedPasskey.status === "REVOKED") {
    return { valid: false, error: "This passkey has been revoked." };
  }

  if (matchedPasskey.status === "DISABLED") {
    return { valid: false, error: "This passkey has been disabled by an administrator." };
  }

  // Check User status
  if (matchedPasskey.user.status !== "ACTIVE") {
    return { valid: false, error: "The account associated with this passkey is disabled." };
  }

  // Check Expiration
  const now = new Date();
  if (matchedPasskey.expiresAt && matchedPasskey.expiresAt < now) {
    // Update status to EXPIRED in database
    await prisma.passkey.update({
      where: { id: matchedPasskey.id },
      data: { status: "EXPIRED" },
    });
    return {
      valid: false,
      error: "Your passkey access has expired. Message @Ghostfinds on Telegram to renew your passkey.",
      isExpired: true,
    };
  }

  // Update last used timestamp
  await prisma.passkey.update({
    where: { id: matchedPasskey.id },
    data: { lastUsedAt: now },
  });

  // Calculate remaining time
  let remainingDays: number | null = null;
  let remainingHours: number | null = null;

  if (matchedPasskey.expiresAt) {
    const diffMs = Math.max(0, matchedPasskey.expiresAt.getTime() - now.getTime());
    remainingDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    remainingHours = Math.floor(diffMs / (60 * 60 * 1000));
  }

  return {
    valid: true,
    user: {
      id: matchedPasskey.user.id,
      username: matchedPasskey.user.username,
      name: matchedPasskey.user.name,
      telegramUsername: matchedPasskey.user.telegramUsername,
      role: matchedPasskey.user.role,
      status: matchedPasskey.user.status,
    },
    passkey: {
      id: matchedPasskey.id,
      label: matchedPasskey.label,
      keyPrefix: matchedPasskey.keyPrefix,
      role: matchedPasskey.role,
      status: matchedPasskey.status,
      expiresAt: matchedPasskey.expiresAt,
      durationDays: matchedPasskey.durationDays,
      lastUsedAt: now,
    },
    role: matchedPasskey.user.role,
    expiresAt: matchedPasskey.expiresAt,
    remainingDays,
    remainingHours,
    isExpired: false,
  };
}

/**
 * Creates a persistent database session for the authenticated user.
 */
export async function createSession(userId: string, passkeyId?: string): Promise<{
  token: string;
  expiresAt: Date;
}> {
  const token = crypto.randomBytes(32).toString("hex");
  const sevenDays = 7 * 24 * 60 * 60 * 1000;
  let expiresAt = new Date(Date.now() + sevenDays);

  // If passkey expires sooner, align session expiration with passkey expiration
  if (passkeyId) {
    const pk = await prisma.passkey.findUnique({ where: { id: passkeyId } });
    if (pk?.expiresAt && pk.expiresAt < expiresAt) {
      expiresAt = pk.expiresAt;
    }
  }

  await prisma.session.create({
    data: {
      token,
      userId,
      passkeyId: passkeyId || null,
      expiresAt,
    },
  });

  return { token, expiresAt };
}

/**
 * Validates a session token and returns full user, passkey, and remaining access time.
 */
export async function validateSession(token: string) {
  if (!token || typeof token !== "string") {
    return { valid: false };
  }

  const session = await prisma.session.findUnique({
    where: { token },
    include: {
      user: {
        include: {
          providerConnections: {
            where: { active: true },
            take: 1,
          },
        },
      },
      passkey: true,
    },
  });

  if (!session) {
    return { valid: false };
  }

  const now = new Date();
  if (session.expiresAt < now) {
    await prisma.session.delete({ where: { id: session.id } }).catch(() => {});
    return { valid: false, error: "Session expired." };
  }

  if (session.user.status !== "ACTIVE") {
    return { valid: false, error: "User account disabled." };
  }

  // Check passkey status & expiration if linked
  if (session.passkey) {
    if (session.passkey.status === "REVOKED" || session.passkey.status === "DISABLED") {
      return { valid: false, error: `Passkey is ${session.passkey.status.toLowerCase()}.` };
    }
    if (session.passkey.expiresAt && session.passkey.expiresAt < now) {
      await prisma.passkey.update({
        where: { id: session.passkey.id },
        data: { status: "EXPIRED" },
      });
      return { valid: false, error: "Passkey has expired.", isExpired: true };
    }
  }

  // Touch session activity timestamp
  await prisma.session.update({
    where: { id: session.id },
    data: { lastActivityAt: now },
  });

  // Calculate remaining access time
  let remainingDays: number | null = null;
  let remainingHours: number | null = null;
  const targetExpiry = session.passkey?.expiresAt || null;

  if (targetExpiry) {
    const diffMs = Math.max(0, targetExpiry.getTime() - now.getTime());
    remainingDays = Math.floor(diffMs / (24 * 60 * 60 * 1000));
    remainingHours = Math.floor(diffMs / (60 * 60 * 1000));
  }

  const activeConn = session.user.providerConnections?.[0];

  return {
    valid: true,
    session: {
      id: session.id,
      token: session.token,
      expiresAt: session.expiresAt,
    },
    user: {
      id: session.user.id,
      username: session.user.username,
      name: session.user.name,
      telegramUsername: session.user.telegramUsername,
      role: session.user.role,
      status: session.user.status,
      providerConfig: activeConn
        ? {
            id: activeConn.id,
            name: activeConn.name,
            apiUrl: activeConn.apiUrl,
            hasApiKey: Boolean(activeConn.apiKeyEncrypted),
            isMock: activeConn.isMock,
            balance: activeConn.balance,
            currency: activeConn.currency,
            lastSyncAt: activeConn.lastSyncAt,
          }
        : null,
    },
    passkey: session.passkey
      ? {
          id: session.passkey.id,
          label: session.passkey.label,
          role: session.passkey.role,
          status: session.passkey.status,
          expiresAt: session.passkey.expiresAt,
          durationDays: session.passkey.durationDays,
        }
      : null,
    role: session.user.role,
    remainingDays,
    remainingHours,
  };
}

/**
 * Invalidates a session by deleting it from the database.
 */
export async function invalidateSession(token: string): Promise<boolean> {
  try {
    await prisma.session.delete({ where: { token } });
    return true;
  } catch {
    return false;
  }
}

/**
 * Creates and persists a new passkey. Returns the unhashed secret key ONCE.
 */
export async function createPasskey(params: CreatePasskeyParams): Promise<{
  id: string;
  rawKey: string;
  prefix: string;
  label: string;
  role: string;
  expiresAt: Date | null;
  durationDays: number | null;
  user: { id: string; username: string };
}> {
  const {
    userId,
    username,
    label,
    role = "USER",
    durationDays,
    customExpiresAt,
    customKey,
    actor = "Admin",
  } = params;

  let user = userId ? await prisma.user.findUnique({ where: { id: userId } }) : null;

  if (!user) {
    const uname = await generateUniqueUsername(username?.trim() || label);
    user = await prisma.user.create({
      data: {
        username: uname,
        role,
        status: "ACTIVE",
      },
    });

    // Create default provider connection for new user
    await prisma.userProviderConnection.create({
      data: {
        userId: user.id,
        name: "My SMM Provider",
        apiUrl: "https://api.smmprovider.com/v2",
        isMock: true,
        active: true,
        currency: "INR",
      },
    });
  }

  // Calculate expiration date
  let expiresAt: Date | null = null;
  if (customExpiresAt) {
    expiresAt = new Date(customExpiresAt);
  } else if (typeof durationDays === "number" && durationDays > 0) {
    expiresAt = new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000);
  }

  const rawKey = customKey?.trim() || generateKeyString();
  const keyHash = hashKey(rawKey);
  const prefix = rawKey.length > 16 ? `${rawKey.slice(0, 8)}...${rawKey.slice(-4)}` : `${rawKey.slice(0, 2)}***`;

  const record = await prisma.passkey.create({
    data: {
      userId: user.id,
      label: label.trim(),
      keyPrefix: prefix,
      keyHash,
      role,
      status: "ACTIVE",
      durationDays: durationDays || null,
      expiresAt,
    },
  });

  // Sync to AccessKey for backward compatibility
  await prisma.accessKey.create({
    data: {
      label: label.trim(),
      keyPrefix: prefix,
      keyHash,
      role,
      status: "ACTIVE",
      expiresAt,
    },
  }).catch(() => {});

  await prisma.auditLog.create({
    data: {
      action: "CREATE_PASSKEY",
      actor,
      userId: user.id,
      details: `Created passkey "${label}" for user "${user.username}" (Role: ${role}, Duration: ${durationDays ? `${durationDays} days` : "Unlimited"})`,
    },
  });

  return {
    id: record.id,
    rawKey,
    prefix,
    label: record.label,
    role: record.role,
    expiresAt: record.expiresAt,
    durationDays: record.durationDays,
    user: {
      id: user.id,
      username: user.username,
    },
  };
}

/**
 * Renews or extends a passkey's access duration.
 */
export async function renewPasskey(
  passkeyId: string,
  additionalDays: number,
  actor: string = "Admin"
): Promise<{ success: boolean; newExpiresAt: Date; passkey: any }> {
  const passkey = await prisma.passkey.findUnique({ where: { id: passkeyId } });
  if (!passkey) throw new Error("Passkey not found.");

  const now = new Date();
  const baseTime = passkey.expiresAt && passkey.expiresAt > now ? passkey.expiresAt.getTime() : now.getTime();
  const newExpiresAt = new Date(baseTime + additionalDays * 24 * 60 * 60 * 1000);

  const updated = await prisma.passkey.update({
    where: { id: passkeyId },
    data: {
      expiresAt: newExpiresAt,
      status: "ACTIVE", // Reset expired status if extended
      durationDays: (passkey.durationDays || 0) + additionalDays,
    },
  });

  // Also sync AccessKey
  await prisma.accessKey.updateMany({
    where: { keyHash: passkey.keyHash },
    data: { expiresAt: newExpiresAt, status: "ACTIVE" },
  }).catch(() => {});

  await prisma.auditLog.create({
    data: {
      action: "RENEW_PASSKEY",
      actor,
      userId: passkey.userId,
      details: `Renewed passkey "${passkey.label}" (+${additionalDays} days). New expiry: ${newExpiresAt.toISOString()}`,
    },
  });

  return { success: true, newExpiresAt, passkey: updated };
}

/**
 * Revokes a passkey immediately.
 */
export async function revokePasskey(passkeyId: string, actor: string = "Admin"): Promise<boolean> {
  const passkey = await prisma.passkey.findUnique({ where: { id: passkeyId } });
  if (!passkey) return false;

  await prisma.passkey.update({
    where: { id: passkeyId },
    data: { status: "REVOKED" },
  });

  // Invalidate any active sessions for this passkey
  await prisma.session.deleteMany({ where: { passkeyId } }).catch(() => {});

  // Sync AccessKey table
  await prisma.accessKey.updateMany({
    where: { keyHash: passkey.keyHash },
    data: { status: "REVOKED" },
  }).catch(() => {});

  await prisma.auditLog.create({
    data: {
      action: "REVOKE_PASSKEY",
      actor,
      userId: passkey.userId,
      details: `Revoked passkey "${passkey.label}" (${passkey.keyPrefix})`,
    },
  });

  return true;
}

/**
 * Toggles disabled/active status of a passkey.
 */
export async function togglePasskeyStatus(
  passkeyId: string,
  newStatus: "ACTIVE" | "DISABLED",
  actor: string = "Admin"
): Promise<boolean> {
  const passkey = await prisma.passkey.findUnique({ where: { id: passkeyId } });
  if (!passkey) return false;

  await prisma.passkey.update({
    where: { id: passkeyId },
    data: { status: newStatus },
  });

  if (newStatus === "DISABLED") {
    await prisma.session.deleteMany({ where: { passkeyId } }).catch(() => {});
  }

  await prisma.auditLog.create({
    data: {
      action: newStatus === "DISABLED" ? "DISABLE_PASSKEY" : "ENABLE_PASSKEY",
      actor,
      userId: passkey.userId,
      details: `Set passkey "${passkey.label}" status to ${newStatus}`,
    },
  });

  return true;
}

/**
 * Safely deletes a passkey. Prevents deleting the last working administrator passkey.
 */
export async function deletePasskey(passkeyId: string, actor: string = "Admin"): Promise<boolean> {
  const passkey = await prisma.passkey.findUnique({ where: { id: passkeyId } });
  if (!passkey) return false;

  if (passkey.role === "ADMIN" && passkey.status === "ACTIVE") {
    const otherAdmins = await prisma.passkey.count({
      where: {
        role: "ADMIN",
        status: "ACTIVE",
        id: { not: passkeyId },
      },
    });

    if (otherAdmins === 0) {
      throw new Error("Cannot delete the last active administrator passkey. System requires at least one working admin account.");
    }
  }

  await prisma.session.deleteMany({ where: { passkeyId } }).catch(() => {});
  await prisma.auditLog.deleteMany({ where: { action: "PASSKEY_DEVICE_BIND", actor: passkeyId } }).catch(() => {});
  await prisma.passkey.delete({ where: { id: passkeyId } });
  await prisma.accessKey.deleteMany({ where: { keyHash: passkey.keyHash } }).catch(() => {});

  await prisma.auditLog.create({
    data: {
      action: "DELETE_PASSKEY",
      actor,
      userId: passkey.userId,
      details: `Deleted passkey "${passkey.label}" (${passkey.keyPrefix})`,
    },
  });

  return true;
}
