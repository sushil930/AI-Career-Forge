import dns from 'node:dns/promises';
import net from 'node:net';
import { LlmRequestError } from '../config/aiProviders';

export interface PinnedBaseUrlResult {
    baseUrl: string;
    hostname: string;
    pinnedAddress: string;
    pinnedFamily: 4 | 6;
}

const isBlockedIpv4 = (ip: string): boolean => {
    const parts = ip.split('.').map((part) => Number(part));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return true;
    }
    const [a, b] = parts;

    if (a === 0) return true; // 0.0.0.0/8
    if (a === 10) return true; // 10.0.0.0/8
    if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 (CGNAT)
    if (a === 127) return true; // 127.0.0.0/8 (loopback)
    if (a === 169 && b === 254) return true; // 169.254.0.0/16 (link-local / metadata)
    if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
    if (a === 192 && b === 0 && parts[2] === 0) return true; // 192.0.0.0/24
    if (a === 192 && b === 168) return true; // 192.168.0.0/16
    if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15
    if (a >= 224) return true; // multicast & reserved

    return false;
};

const ipv4ToBigInt = (ip: string): bigint | null => {
    const parts = ip.split('.').map((part) => Number(part));
    if (parts.length !== 4 || parts.some((n) => !Number.isInteger(n) || n < 0 || n > 255)) {
        return null;
    }
    return (
        (BigInt(parts[0]) << 24n) |
        (BigInt(parts[1]) << 16n) |
        (BigInt(parts[2]) << 8n) |
        BigInt(parts[3])
    );
};

const parseIpv6ToBigInt = (rawIp: string): bigint | null => {
    let ip = rawIp.trim().toLowerCase().replace(/^\[|\]$/g, '');
    const zoneIndex = ip.indexOf('%');
    if (zoneIndex !== -1) {
        ip = ip.slice(0, zoneIndex);
    }

    // Expand trailing dotted-quad IPv4 segment (e.g., ::ffff:127.0.0.1 or ::127.0.0.1)
    const lastColon = ip.lastIndexOf(':');
    if (lastColon !== -1 && ip.slice(lastColon + 1).includes('.')) {
        const ipv4Part = ip.slice(lastColon + 1);
        const v4 = ipv4ToBigInt(ipv4Part);
        if (v4 === null) return null;
        const high = ((v4 >> 16n) & 0xffffn).toString(16);
        const low = (v4 & 0xffffn).toString(16);
        ip = `${ip.slice(0, lastColon)}:${high}:${low}`;
    }

    const halves = ip.split('::');
    if (halves.length > 2) return null;

    const leftGroups = halves[0] ? halves[0].split(':').filter(Boolean) : [];
    const rightGroups = halves.length === 2 && halves[1] ? halves[1].split(':').filter(Boolean) : [];

    let groups: string[];
    if (halves.length === 2) {
        const missing = 8 - (leftGroups.length + rightGroups.length);
        if (missing < 1) return null;
        groups = [...leftGroups, ...Array<string>(missing).fill('0'), ...rightGroups];
    } else {
        if (leftGroups.length !== 8) return null;
        groups = leftGroups;
    }

    let value = 0n;
    for (const group of groups) {
        if (!/^[0-9a-f]{1,4}$/.test(group)) return null;
        value = (value << 16n) | BigInt(parseInt(group, 16));
    }
    return value;
};

const inIpv6Cidr = (value: bigint, prefixHex: string, prefixBits: number): boolean => {
    const prefixValue = parseIpv6ToBigInt(prefixHex);
    if (prefixValue === null) return false;
    const shift = BigInt(128 - prefixBits);
    return (value >> shift) === (prefixValue >> shift);
};

const low32ToIpv4 = (value: bigint): string => {
    const a = Number((value >> 24n) & 0xffn);
    const b = Number((value >> 16n) & 0xffn);
    const c = Number((value >> 8n) & 0xffn);
    const d = Number(value & 0xffn);
    return `${a}.${b}.${c}.${d}`;
};

const isBlockedIpv6 = (ip: string): boolean => {
    const value = parseIpv6ToBigInt(ip);
    if (value === null) return true;

    // ::/96 covers unspecified (::, ::0, 0::0), loopback (::1), and deprecated IPv4-compatible addresses
    if (inIpv6Cidr(value, '::', 96)) return true;

    // IPv4-mapped (::ffff:0:0/96) and IPv4-translated SIIT (::ffff:0:0:0/96)
    if (inIpv6Cidr(value, '::ffff:0:0', 96) || inIpv6Cidr(value, '::ffff:0:0:0', 96)) {
        return isBlockedIpv4(low32ToIpv4(value));
    }

    // NAT64 well-known & local-use prefixes
    if (inIpv6Cidr(value, '64:ff9b::', 96)) return true;
    if (inIpv6Cidr(value, '64:ff9b:1::', 48)) return true;

    if (inIpv6Cidr(value, '100::', 64)) return true; // discard-only
    if (inIpv6Cidr(value, '2001::', 32)) return true; // Teredo
    if (inIpv6Cidr(value, '2001:db8::', 32)) return true; // documentation
    if (inIpv6Cidr(value, '2002::', 16)) return true; // 6to4
    if (inIpv6Cidr(value, 'fc00::', 7)) return true; // unique-local
    if (inIpv6Cidr(value, 'fe80::', 10)) return true; // link-local
    if (inIpv6Cidr(value, 'fec0::', 10)) return true; // deprecated site-local
    if (inIpv6Cidr(value, 'ff00::', 8)) return true; // multicast

    return false;
};

export const isBlockedIpAddress = (rawIp: string): boolean => {
    const ip = rawIp.trim().replace(/^\[|\]$/g, '');
    const version = net.isIP(ip);
    if (version === 4) {
        return isBlockedIpv4(ip);
    }
    if (version === 6) {
        return isBlockedIpv6(ip);
    }
    return true;
};

/**
 * Validates that a custom OpenAI-compatible base URL is public HTTPS and returns a pinned IP
 * so outbound HTTPS requests cannot suffer DNS-rebinding TOCTOU.
 */
export const resolvePinnedCustomBaseUrl = async (rawUrl: string): Promise<PinnedBaseUrlResult> => {
    const trimmed = rawUrl.trim();
    if (!trimmed) {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'Custom base URL is required for the custom provider.',
            'custom'
        );
    }

    let parsed: URL;
    try {
        parsed = new URL(trimmed);
    } catch {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'Custom base URL must be a valid HTTPS URL.',
            'custom'
        );
    }

    if (parsed.protocol !== 'https:') {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'Custom base URL must use https://.',
            'custom'
        );
    }

    if (parsed.username || parsed.password) {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'Custom base URL must not contain embedded credentials.',
            'custom'
        );
    }

    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').replace(/\.+$/, '').toLowerCase();
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.localhost')) {
        throw new LlmRequestError(
            400,
            'INVALID_BYOK_CONFIG',
            'Custom base URL must point to a public HTTPS host.',
            'custom'
        );
    }

    const literalVersion = net.isIP(hostname);
    let pinnedAddress: string;
    let pinnedFamily: 4 | 6;

    if (literalVersion !== 0) {
        if (isBlockedIpAddress(hostname)) {
            throw new LlmRequestError(
                400,
                'INVALID_BYOK_CONFIG',
                'Custom base URL cannot target private or local network addresses.',
                'custom'
            );
        }
        pinnedAddress = hostname;
        pinnedFamily = literalVersion === 6 ? 6 : 4;
    } else {
        let records: Array<{ address: string; family: number }>;
        try {
            records = await dns.lookup(hostname, { all: true });
        } catch {
            throw new LlmRequestError(
                400,
                'INVALID_BYOK_CONFIG',
                'Custom base URL hostname could not be resolved.',
                'custom'
            );
        }

        if (!records.length || records.some((record) => isBlockedIpAddress(record.address))) {
            throw new LlmRequestError(
                400,
                'INVALID_BYOK_CONFIG',
                'Custom base URL cannot resolve to private or local network addresses.',
                'custom'
            );
        }

        pinnedAddress = records[0].address;
        pinnedFamily = records[0].family === 6 ? 6 : 4;
    }

    const normalizedPath = parsed.pathname.replace(/\/+$/, '');
    return {
        baseUrl: `${parsed.origin}${normalizedPath}`,
        hostname,
        pinnedAddress,
        pinnedFamily,
    };
};

/**
 * Validates that a user-supplied custom OpenAI-compatible base URL is public HTTPS.
 */
export const validateCustomBaseUrl = async (rawUrl: string): Promise<string> => {
    const resolved = await resolvePinnedCustomBaseUrl(rawUrl);
    return resolved.baseUrl;
};
