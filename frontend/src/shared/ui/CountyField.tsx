import { Autocomplete, TextField } from '@mui/material';
import { RO_COUNTIES } from '../utils/counties';

/** County picker limited to the official list, so filters by county stay consistent (a legacy value is kept selectable). */
export function CountyField({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  const options = value && !RO_COUNTIES.includes(value) ? [value, ...RO_COUNTIES] : RO_COUNTIES;
  return (
    <Autocomplete options={options} value={value || null} onChange={(_, v) => onChange(v ?? '')} autoHighlight
      renderInput={(params) => <TextField {...params} label={label} />} />
  );
}
