/**
 * Схема дополнительных полей профиля (ключи в profile.customFields).
 * Общая для ProfileScreen (редактирование) и списков анкет.
 * @type {Array<{ key: string, label: string, type: 'text' | 'number' | 'date' | 'select', options?: Array<string | { value: string, label: string }> }>}
 */
export const CUSTOM_FIELDS_SCHEMA = [
  { key: 'phone', label: 'Телефон', type: 'text' },
  { key: 'experienceYears', label: 'Опыт (лет)', type: 'number' },
  { key: 'startDate', label: 'Дата (YYYY-MM-DD)', type: 'date' },
  {
    key: 'region',
    label: 'Регион',
    type: 'select',
    options: [
      { value: 'nw', label: 'Северо-Запад' },
      { value: 'c', label: 'Центр' },
      { value: 's', label: 'Юг' },
    ],
  },
];

const schemaByKey = Object.fromEntries(CUSTOM_FIELDS_SCHEMA.map((d) => [d.key, d]));

function resolveSelectDisplay(def, raw) {
  if (!def?.options || !Array.isArray(def.options)) return null;
  const v = raw == null ? '' : String(raw);
  for (const o of def.options) {
    if (typeof o === 'string') {
      if (o === v) return o;
    } else if (o && String(o.value) === v) {
      return o.label ?? String(o.value);
    }
  }
  return v === '' ? null : v;
}

/** Строка для отображения; null/пустое — не показывать строку */
export function formatProfileCustomFieldValue(key, raw) {
  if (raw === undefined) return null;
  const def = schemaByKey[key];
  if (def?.type === 'select') {
    const s = resolveSelectDisplay(def, raw);
    return s == null || String(s).trim() === '' ? null : String(s);
  }
  if (raw == null) return null;
  if (typeof raw === 'string') {
    const t = raw.trim();
    return t === '' ? null : t;
  }
  if (typeof raw === 'number') return Number.isFinite(raw) ? String(raw) : null;
  if (typeof raw === 'boolean') return raw ? 'Да' : 'Нет';
  if (Array.isArray(raw)) {
    if (!raw.length) return null;
    const parts = raw
      .map((x) => {
        if (x == null) return null;
        if (typeof x === 'object') {
          try {
            return JSON.stringify(x);
          } catch {
            return null;
          }
        }
        return String(x);
      })
      .filter(Boolean);
    return parts.length ? parts.join(', ') : null;
  }
  if (typeof raw === 'object') {
    if (Object.keys(raw).length === 0) return null;
    try {
      return JSON.stringify(raw);
    } catch {
      return null;
    }
  }
  return String(raw);
}

export function profileCustomFieldLabel(key) {
  return schemaByKey[key]?.label ?? key;
}

/** Строки для списка анкет: только непустые значения, ключи по алфавиту (ru) */
export function profileCustomFieldRows(customFields) {
  if (!customFields || typeof customFields !== 'object' || Array.isArray(customFields)) return [];
  const keys = Object.keys(customFields).sort((a, b) => a.localeCompare(b, 'ru'));
  const rows = [];
  for (const key of keys) {
    const value = formatProfileCustomFieldValue(key, customFields[key]);
    if (value == null || value === '') continue;
    rows.push({ key, label: profileCustomFieldLabel(key), value });
  }
  return rows;
}
