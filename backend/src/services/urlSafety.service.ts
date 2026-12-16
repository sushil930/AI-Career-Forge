import dns from 'node:dns/promises';
import net from 'node:net';
import { LlmRequestError } from '../config/aiProviders';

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

const extractMappedIpv4 = (ipv6: string): string | null => {
    const lower = ipv6.toLowerCase();
    const mappedPrefix = '::ffff:';
    if (!lower.startsWith(mappedPrefix)) {
        return null;
    }

    const tail = lower.slice(mappedPrefix.length);
    if (net.isIP(tail) === 4) {
        return tail;
    }

    const hexGroups = tail.split(':');
    if (hexGroups.length === 2 && hexGroups.every((g) => /^[0-9a-f]{1,4}$/.test(g))) {
        const high = parseInt(hexGroups[0], 16);
        const low = parseInt(hexGroups[1], 16);
        return `${(high >> 8) & 0xff}.${high & 0xff}.${(low >> 8) & 0xff}.${low & 0xff}`;
    }

    return null;
};

const expandIpv6FirstHextet = (ip: string): number | null => {
    const lower = ip.toLowerCase();
    const first = lower.split(':')[0];
    if (!first) return 0;
    const parsed = parseInt(first, 16);
    return Number.isNaN(parsed) ? null : parsed;
};

export const isBlockedIpAddress = (rawIp: string): boolean => {
    const ip = rawIp.trim().replace(/^\[|\]$/g, '');
    const version = net.isIP(ip);
    if (version === 4) {
        return isBlockedIpv4(ip);
    }
    if (version !== 6) {
        return true;
    }

    const lower = ip.toLowerCase();
    if (lower === '::' || lower === '::1') return true;
    if (/^0*:0*:0*:0*:0*:0*:0*:(?:0|1)$/.test(lower)) return true;

    const mappedIpv4 = extractMappedIpv4(lower);
    if (mappedIpv4) {
        return isBlockedIpv4(mappedIpv4);
    }

    // Also guard expanded IPv4-mapped form like 0:0:0:0:0:ffff:7f00:1
    const expandedMapped = lower.match(/(?:^|:)ffff:([0-9a-f.]+(?::[0-9a-f]+)?)$/);
    if (expandedMapped && expandedMapped[1]) {
        const candidate = extractMappedIpv4(`::ffff:${expandedMapped[1]}`);
        if (candidate) {
            return isBlockedIpv4(candidate);
        }
    }

    const firstHextet = expandIpv6FirstHextet(lower);
    if (firstHextet === null) return true;
    if ((firstHextet & 0xfe00) === 0xfc00) return true; // fc00::/7 (unique-local)
    if ((firstHextet & 0xffc0) === 0xfe80) return true; // fe80::/10 (link-local)
    if ((firstHextet & 0xff00) === 0xff00) return true; // ff00::/8 (multicast)

    return false;
};

/**
 * Validates that a user-supplied custom OpenAI-compatible base URL is public HTTPS.
 */
export const validateCustomBaseUrl = async (rawUrl: string): Promise<string> => {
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

    if (net.isIP(hostname) !== 0) {
        if (isBlockedIpAddress(hostname)) {
            throw new LlmRequestError(
                400,
                'INVALID_BYOK_CONFIG',
                'Custom base URL cannot target private or local network addresses.',
                'custom'
            );
        }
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
    }

    const normalizedPath = parsed.pathname.replace(/\/+$/, '');
    return `${parsed.origin}${normalizedPath}`;
};
