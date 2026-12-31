/**
 * Canonical Genesis URL & MCP-gateway guard — TypeScript mirror of
 * `awdk/adk/control_plane.py`.
 *
 * Precedence:
 *   1. Direct Genesis override: AITHER_GENESIS_URL -> NEXT_PUBLIC_GENESIS_URL ->
 *      AITHER_API_URL -> deprecated AITHER_GATEWAY_URL.
 *      Any URL pointing at an MCP-only gateway (mcp.aitherium.com,
 *      gateway.aitherium.com, loopback :8182, or AITHER_MCP_URL /
 *      AITHER_MCP_GATEWAY_URL) is rejected so Genesis routes never 404 silently.
 *   2. Control-plane proxy: (AITHER_PORTAL_URL || AITHER_ELYSIUM_URL ||
 *      'https://api.aitherium.com') + '/api/genesis' (or '/api/bridge/genesis').
 */

export const DEFAULT_CONTROL_PLANE = 'https://api.aitherium.com';
export const GENESIS_PROXY_PREFIX = '/api/genesis';
export const GENESIS_BRIDGE_PREFIX = '/api/bridge/genesis';
export const MCP_GATEWAY_HOSTS = new Set(['mcp.aitherium.com', 'gateway.aitherium.com']);
export const MCP_GATEWAY_LOCAL_PORT = 8182;

export type EnvLike = Record<string, string | undefined>;

function readDefaultEnv(): EnvLike {
  if (typeof process !== 'undefined' && process && process.env) {
    return process.env as EnvLike;
  }
  return {};
}

export function namesMcpGateway(url: string, env: EnvLike = readDefaultEnv()): boolean {
  const raw = (url || '').trim();
  if (!raw) return false;
  let parsed: URL;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  const host = parsed.hostname.toLowerCase();
  const port = parsed.port ? Number(parsed.port) : null;
  if (!host) return false;

  const hosts = new Set(MCP_GATEWAY_HOSTS);
  for (const key of ['AITHER_MCP_URL', 'AITHER_MCP_GATEWAY_URL']) {
    const val = (env[key] || '').trim();
    if (!val) continue;
    try {
      const other = new URL(val);
      const otherHost = other.hostname.toLowerCase();
      const otherPort = other.port ? Number(other.port) : null;
      if (otherHost) {
        hosts.add(otherHost);
        if (otherPort !== null && host === otherHost && port === otherPort) {
          return true;
        }
      }
    } catch {
      continue;
    }
  }
  if (host === '127.0.0.1' || host === 'localhost' || host === '::1' || host === '[::1]') {
    return port === MCP_GATEWAY_LOCAL_PORT;
  }
  return hosts.has(host);
}

export function resolveControlPlaneUrl(env: EnvLike = readDefaultEnv()): string {
  const raw = (env.AITHER_PORTAL_URL || env.AITHER_ELYSIUM_URL || DEFAULT_CONTROL_PLANE).trim();
  return (raw || DEFAULT_CONTROL_PLANE).replace(/\/+$/, '');
}

export function resolveGenesisOverride(env: EnvLike = readDefaultEnv()): string {
  for (const key of [
    'AITHER_GENESIS_URL',
    'NEXT_PUBLIC_GENESIS_URL',
    'AITHER_API_URL',
    'AITHER_GATEWAY_URL',
  ]) {
    const explicit = (env[key] || '').trim();
    if (explicit && !namesMcpGateway(explicit, env)) {
      return explicit.replace(/\/+$/, '');
    }
  }
  return '';
}

/** Base URL for allowlisted Genesis API routes (`/api/genesis` proxy fallback). */
export function resolveGenesisBase(env: EnvLike = readDefaultEnv()): string {
  return resolveGenesisOverride(env) || `${resolveControlPlaneUrl(env)}${GENESIS_PROXY_PREFIX}`;
}

/** Base URL for Genesis data-plane routes (`/api/bridge/genesis` fallback). */
export function resolveGenesisDataBase(env: EnvLike = readDefaultEnv()): string {
  return resolveGenesisOverride(env) || `${resolveControlPlaneUrl(env)}${GENESIS_BRIDGE_PREFIX}`;
}
