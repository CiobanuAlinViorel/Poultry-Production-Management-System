import { Alert, Box, Button, Dialog, DialogActions, DialogContent, DialogTitle, Grid2 as Grid, MenuItem, TextField } from '@mui/material';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';

export interface FieldDef {
  key: string;
  label: string;
  type?: 'text' | 'number' | 'date' | 'datetime-local' | 'select';
  required?: boolean;
  options?: { value: string; label: string }[];
  helperText?: string;
  /** Half-width on tablets/desktop (two fields per row). */
  half?: boolean;
}

export type FormValues = Record<string, string>;

/** Small create/edit form described by field definitions; values are strings, the caller maps them to the request. */
export function EntityFormDialog({ title, fields, initial, onClose, onSubmit, submitting, intro }: {
  title: ReactNode; fields: FieldDef[]; initial?: FormValues; onClose: () => void; submitting?: boolean; intro?: ReactNode;
  onSubmit: (values: FormValues, fail: (message: string) => void) => void;
}) {
  const { t } = useTranslation();
  const { t: te } = useTranslation('errors');
  const [values, setValues] = useState<FormValues>(() => Object.fromEntries(fields.map((f) => [f.key, initial?.[f.key] ?? ''])));
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    const missing = fields.filter((f) => f.required && !(values[f.key] ?? '').trim()).map((f) => f.label);
    if (missing.length) { setError(`${te('required')}: ${missing.join(', ')}`); return; }
    setError(null);
    onSubmit(values, setError);
  };
  return (
    <Dialog open onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle>{title}</DialogTitle>
      <Box component="form" onSubmit={(e) => { e.preventDefault(); submit(); }} noValidate>
        <DialogContent>
          {intro && <Alert severity="info" sx={{ mb: 2 }}>{intro}</Alert>}
          {error && <Alert severity="error" sx={{ mb: 2 }}>{error}</Alert>}
          <Grid container spacing={2} sx={{ pt: 1 }}>
            {fields.map((f, i) => (
              <Grid key={f.key} size={{ xs: 12, sm: f.half ? 6 : 12 }}>
                <TextField fullWidth select={f.type === 'select'} type={f.type && f.type !== 'select' ? f.type : 'text'} required={f.required} label={f.label}
                  value={values[f.key] ?? ''} onChange={(e) => setValues((prev) => ({ ...prev, [f.key]: e.target.value }))} helperText={f.helperText}
                  autoFocus={i === 0} slotProps={{ inputLabel: f.type === 'date' || f.type === 'datetime-local' ? { shrink: true } : undefined, htmlInput: f.type === 'number' ? { min: 0, step: 'any' } : undefined }}>
                  {f.type === 'select' && (f.options ?? []).map((o) => <MenuItem key={o.value} value={o.value}>{o.label}</MenuItem>)}
                </TextField>
              </Grid>
            ))}
          </Grid>
        </DialogContent>
        <DialogActions>
          <Button onClick={onClose}>{t('cancel')}</Button>
          <Button type="submit" variant="contained" disabled={submitting}>{t('save')}</Button>
        </DialogActions>
      </Box>
    </Dialog>
  );
}

/** '' → undefined, otherwise a number. */
export const num = (v?: string) => (v === undefined || v.trim() === '' ? undefined : Number(v));
/** '' → undefined. */
export const opt = (v?: string) => (v === undefined || v.trim() === '' ? undefined : v.trim());
/** Date (YYYY-MM-DD) or datetime-local value → ISO instant; dates are taken at local noon so they never shift a day. */
export const toInstant = (v?: string) => {
  if (!v) return undefined;
  return new Date(v.length === 10 ? `${v}T12:00:00` : v).toISOString();
};
export const today = () => new Date().toISOString().slice(0, 10);
