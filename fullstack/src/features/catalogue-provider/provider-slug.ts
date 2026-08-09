const SLUG_PART = /[^a-z0-9]+/g;

function part(value: string, fallback: string): string {
  return (
    value
      .normalize("NFKD")
      .toLowerCase()
      .replace(SLUG_PART, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || fallback
  );
}

/** Collision-safe public slug; identity is still validated server-side. */
export function createProviderMangaSlug(
  source: string,
  externalId: string,
  title: string,
): string {
  const identity = Array.from(new TextEncoder().encode(externalId), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  const prefix = `${part(source, "source")}-${identity.length}-${identity}-`;
  return `${prefix}${part(title, "manga")}`.slice(0, 100);
}

export function parseProviderMangaSlug(
  slug: string,
  supportedSources: readonly string[],
): { source: string; externalId: string } | null {
  for (const source of supportedSources) {
    const prefix = `${part(source, "source")}-`;
    if (!slug.startsWith(prefix)) continue;
    const remainder = slug.slice(prefix.length);
    const lengthSeparator = remainder.indexOf("-");
    if (lengthSeparator <= 0) return null;
    const encodedLength = Number(remainder.slice(0, lengthSeparator));
    if (!Number.isSafeInteger(encodedLength) || encodedLength < 2) return null;
    const encodedStart = lengthSeparator + 1;
    const encoded = remainder.slice(encodedStart, encodedStart + encodedLength);
    if (
      encoded.length !== encodedLength ||
      !/^(?:[0-9a-f]{2})+$/.test(encoded)
    ) {
      return null;
    }
    if (remainder[encodedStart + encodedLength] !== "-") return null;
    const bytes = encoded
      .match(/.{2}/g)
      ?.map((value) => Number.parseInt(value, 16));
    if (!bytes) return null;
    return {
      source,
      externalId: new TextDecoder().decode(new Uint8Array(bytes)),
    };
  }
  return null;
}
