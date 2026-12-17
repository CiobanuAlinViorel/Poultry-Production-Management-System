import { Button, MenuItem, Stack, TextField, Typography } from '@mui/material';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

type Primitive = string | number | boolean | null | undefined;

/** Declarative list filter: free-text search, single choice, numeric range or date range. */
export type FilterDef<T> =
  | { key: string; type: 'search'; label?: string; fields: (item: T) => Primitive[] }
  | { key: string; type: 'select'; label: string; options: { value: string; label: string }[]; value: (item: T) => Primitive | Primitive[] }
  | { key: string; type: 'range'; label: string; value: (item: T) => number | null | undefined }
  | { key: string; type: 'dateRange'; label: string; value: (item: T) => string | null | undefined };

export interface RangeValue { min?: string; max?: string }
export type FilterValue = string | RangeValue | undefined;
export type FilterValues = Record<string, FilterValue>;

const shrunkLabelWidth = (label: string) => label.length * 6 + 30;
const fold = (v: Primitive) => String(v ?? '').toLocaleLowerCase('ro').normalize('NFD').replace(/\p{Diacritic}/gu, '');
const isSet = (v: FilterValue) => (typeof v === 'string' ? v !== '' : Boolean(v && ((v.min ?? '') !== '' || (v.max ?? '') !== '')));

export const matchesFilter = <T,>(def: FilterDef<T>, item: T, value: FilterValue): boolean => {
  if (!isSet(value)) return true;
  switch (def.type) {
    case 'search': {
      const q = fold(value as string).trim();
      return !q || def.fields(item).some((f) => fold(f).includes(q));
    }
    case 'select': {
      const v = def.value(item);
      return Array.isArray(v) ? v.some((x) => String(x ?? '') === value) : String(v ?? '') === value;
    }
    case 'range': {
      const { min = '', max = '' } = value as RangeValue;
      const v = def.value(item);
      return v != null && (min === '' || v >= Number(min)) && (max === '' || v <= Number(max));
    }
    case 'dateRange': {
      const { min = '', max = '' } = value as RangeValue;
      const v = def.value(item)?.slice(0, 10);
      return Boolean(v) && (min === '' || (v as string) >= min) && (max === '' || (v as string) <= max);
    }
  }
};

export const applyFilters = <T,>(items: T[], defs: FilterDef<T>[], values: FilterValues) =>
  items.filter((item) => defs.every((d) => matchesFilter(d, item, values[d.key])));

/** Distinct non-empty values (e.g. counties present in the data) as sorted select options. */
export const optionsFrom = <T,>(items: T[], value: (item: T) => string | null | undefined) =>
  [...new Set(items.map(value).filter((v): v is string => Boolean(v)))]
    .sort((a, b) => a.localeCompare(b, 'ro'))
    .map((v) => ({ value: v, label: v }));

export interface ListFilters<T> {
  defs: FilterDef<T>[];
  values: FilterValues;
  set: (key: string, value: FilterValue) => void;
  reset: () => void;
  items: T[];
  total: number;
  activeCount: number;
}

export function useListFilters<T>(items: T[], defs: FilterDef<T>[]): ListFilters<T> {
  const [values, setValues] = useState<FilterValues>({});
  return {
    defs,
    values,
    set: (key, value) => setValues((prev) => ({ ...prev, [key]: value })),
    reset: () => setValues({}),
    items: applyFilters(items, defs, values),
    total: items.length,
    activeCount: Object.values(values).filter(isSet).length,
  };
}

export function FilterBar<T>({ filters, children }: { filters: ListFilters<T>; children?: ReactNode }) {
  const { t } = useTranslation();
  return (
    <Stack direction="row" spacing={1.5} useFlexGap flexWrap="wrap" alignItems="center" sx={{ mb: 2 }}>
      {filters.defs.map((d) => <FilterControl key={d.key} def={d} value={filters.values[d.key]} onChange={(v) => filters.set(d.key, v)} />)}
      {children}
      <Typography variant="body2" color="text.secondary" sx={{ ml: { md: 'auto' } }}>
        {t('filters.showing', { shown: filters.items.length, total: filters.total })}
      </Typography>
      {filters.activeCount > 0 && <Button size="small" onClick={filters.reset}>{t('filters.clear')}</Button>}
    </Stack>
  );
}

function FilterControl<T>({ def, value, onChange }: { def: FilterDef<T>; value: FilterValue; onChange: (v: FilterValue) => void }) {
  const { t } = useTranslation();
  if (def.type === 'search') {
    return <TextField size="small" label={def.label ?? t('search')} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 220 }} />;
  }
  if (def.type === 'select') {
    return (
      <TextField size="small" select label={def.label} value={(value as string) ?? ''} onChange={(e) => onChange(e.target.value)} sx={{ minWidth: 170 }}>
        <MenuItem value="">{t('filters.all')}</MenuItem>
        {def.options.map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
      </TextField>
    );
  }
  const range = (value as RangeValue | undefined) ?? {};
  const type = def.type === 'range' ? 'number' : 'date';
  const field = (bound: 'min' | 'max') => {
    const label = `${def.label} ${t(bound === 'min' ? 'filters.from' : 'filters.to')}`;
    return (
      <TextField size="small" type={type} label={label} value={range[bound] ?? ''}
        onChange={(e) => onChange({ ...range, [bound]: e.target.value })} sx={{ width: Math.max(type === 'number' ? 150 : 170, shrunkLabelWidth(label)) }}
        slotProps={{ inputLabel: { shrink: true }, htmlInput: type === 'number' ? { min: 0 } : undefined }} />
    );
  };
  return <Stack direction="row" spacing={1}>{field('min')}{field('max')}</Stack>;
}
