function formatScalar(val: unknown): string {
  if (val === null) return 'null';
  if (typeof val === 'number' || typeof val === 'boolean') return String(val);
  const str = String(val);
  if (str === '') return '""';
  const safeBare =
    /^[A-Za-z0-9_./:-]+$/.test(str) &&
    !/^(true|false|null|yes|no|on|off|~)$/i.test(str) &&
    !/^\d/.test(str);
  return safeBare ? str : JSON.stringify(str);
}

function isPrimitiveArray(arr: unknown[]): boolean {
  return arr.every((v) => v === null || ['string', 'number', 'boolean'].includes(typeof v));
}

function renderValue(val: unknown, indent: number): string[] {
  const pad = '  '.repeat(indent);

  if (val === null || val === undefined || typeof val !== 'object') {
    return [`${pad}${formatScalar(val ?? null)}`];
  }

  if (Array.isArray(val)) {
    if (val.length === 0) return [`${pad}[]`];
    const lines: string[] = [];
    for (const item of val) {
      if (item !== null && typeof item === 'object' && !Array.isArray(item)) {
        const entries = Object.entries(item as Record<string, unknown>).filter(([, v]) => v !== undefined);
        if (entries.length === 0) {
          lines.push(`${pad}- {}`);
          continue;
        }
        entries.forEach(([k, v], idx) => {
          const prefix = idx === 0 ? `${pad}- ` : `${pad}  `;
          if (v !== null && typeof v === 'object') {
            if (Array.isArray(v) && (v.length === 0 || (isPrimitiveArray(v) && JSON.stringify(v).length <= 72))) {
              lines.push(`${prefix}${k}: [${v.map(formatScalar).join(', ')}]`);
            } else if (!Array.isArray(v) && Object.keys(v).length === 0) {
              lines.push(`${prefix}${k}: {}`);
            } else {
              lines.push(`${prefix}${k}:`);
              lines.push(...renderValue(v, indent + 2));
            }
          } else {
            lines.push(`${prefix}${k}: ${formatScalar(v)}`);
          }
        });
      } else {
        lines.push(`${pad}- ${formatScalar(item)}`);
      }
    }
    return lines;
  }

  const entries = Object.entries(val as Record<string, unknown>).filter(([, v]) => v !== undefined);
  if (entries.length === 0) return [`${pad}{}`];

  const lines: string[] = [];
  for (const [k, v] of entries) {
    if (v !== null && typeof v === 'object') {
      if (Array.isArray(v)) {
        if (v.length === 0 || (isPrimitiveArray(v) && JSON.stringify(v).length <= 72)) {
          lines.push(`${pad}${k}: [${v.map(formatScalar).join(', ')}]`);
        } else {
          lines.push(`${pad}${k}:`);
          lines.push(...renderValue(v, indent + 1));
        }
      } else if (Object.keys(v).length === 0) {
        lines.push(`${pad}${k}: {}`);
      } else {
        lines.push(`${pad}${k}:`);
        lines.push(...renderValue(v, indent + 1));
      }
    } else {
      lines.push(`${pad}${k}: ${formatScalar(v)}`);
    }
  }
  return lines;
}

/**
 * Deterministic, idiomatic 2-space YAML serializer shared across Node CLI and Bun Spine.
 */
export function toCleanYaml(doc: unknown): string {
  return `${renderValue(doc, 0).join('\n')}\n`;
}
