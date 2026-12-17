import { Card, LinearProgress, Stack, Table, TableBody, TableCell, TableHead, TableRow, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export interface Column<T> { key: string; label: ReactNode; render: (row: T) => ReactNode; align?: 'left' | 'right' | 'center' }

/** Compact table used by every list inside a site; rows are clickable when `onRowClick` is given. */
export function DataTable<T>({ rows, columns, rowKey, onRowClick, empty }:
  { rows: T[]; columns: Column<T>[]; rowKey: (row: T) => string; onRowClick?: (row: T) => void; empty: ReactNode }) {
  return (
    <Card sx={{ overflowX: 'auto' }}>
      {rows.length === 0 ? (
        <Typography color="text.secondary" sx={{ p: 4, textAlign: 'center' }}>{empty}</Typography>
      ) : (
        <Table size="small">
          <TableHead><TableRow>{columns.map((c) => <TableCell key={c.key} align={c.align}>{c.label}</TableCell>)}</TableRow></TableHead>
          <TableBody>
            {rows.map((row) => (
              <TableRow key={rowKey(row)} hover onClick={onRowClick ? () => onRowClick(row) : undefined} sx={onRowClick ? { cursor: 'pointer' } : undefined}>
                {columns.map((c) => <TableCell key={c.key} align={c.align}>{c.render(row)}</TableCell>)}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </Card>
  );
}

/** Occupancy-style bar with the percentage next to it. */
export function UsageBar({ value, max }: { value: number; max: number }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <Stack direction="row" spacing={1} alignItems="center" sx={{ minWidth: 120 }}>
      <LinearProgress variant="determinate" value={Math.min(100, pct)} color={pct > 100 ? 'error' : 'primary'} sx={{ flex: 1, height: 8, borderRadius: 4 }} />
      <Typography variant="caption">{pct}%</Typography>
    </Stack>
  );
}
