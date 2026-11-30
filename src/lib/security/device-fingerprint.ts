"use client";

/**
 * Client device identification & anti-emulator detection for passkey single-device binding.
 */

export function getOrCreateDeviceId(): string {
  if (typeof window === "undefined") return "server";
  try {
    let id = localStorage.getItem("aura_device_id");
    if (!id) {
      id = "dev_" + Math.random().toString(36).substring(2, 10) + Date.now().toString(36);
      localStorage.setItem("aura_device_id", id);
    }
    return id;
  } catch {
    return "dev_fallback";
  }
}

export function detectEmulator(): { isEmulator: boolean; reason?: string } {
  if (typeof window === "undefined") return { isEmulator: false };

  const ua = (navigator.userAgent || "").toLowerCase();
  const emulatorKeywords = [
    "nox",
    "bluestacks",
    "ldplayer",
    "memu",
    "genymotion",
    "ttvm",
    "qemu",
    "vbox",
    "andy",
    "bignox",
    "microvirt",
    "droid4x",
  ];

  for (const kw of emulatorKeywords) {
    if (ua.includes(kw)) {
      return { isEmulator: true, reason: `Emulator detected in browser user agent (${kw})` };
    }
  }

  // WebGL virtual GPU detection
  try {
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl") || canvas.getContext("experimental-webgl");
    if (gl) {
      const debugInfo = (gl as any).getExtension("WEBGL_debug_renderer_info");
      if (debugInfo) {
        const renderer = String((gl as any).getParameter(debugInfo.UNMASKED_RENDERER_WEBGL) || "").toLowerCase();
        const virtualGPUs = [
          "swiftshader",
          "llvmpipe",
          "virtualbox",
          "vmware",
          "bluestacks",
          "nox",
          "qemu",
          "mesa offscreen",
        ];
        for (const gpu of virtualGPUs) {
          if (renderer.includes(gpu)) {
            return { isEmulator: true, reason: `Virtual / emulator GPU detected (${renderer})` };
          }
        }
      }
    }
  } catch {
    // ignore
  }

  return { isEmulator: false };
}
