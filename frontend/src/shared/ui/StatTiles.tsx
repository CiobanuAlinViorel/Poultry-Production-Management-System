import { Card, CardContent, Grid2 as Grid, LinearProgress, Typography } from '@mui/material';
import type { ReactNode } from 'react';

export interface Stat { label: ReactNode; value: ReactNode; hint?: ReactNode; progress?: number }

/** The "situation" of a site at a glance: one small card per figure, optionally with a progress bar. */
export function StatTiles({ items }: { items: Stat[] }) {
  return (
    <Grid container spacing={2} sx={{ mb: 3 }}>
      {items.map((s, i) => (
        <Grid key={i} size={{ xs: 6, sm: 4, md: 3, lg: 12 / Math.min(6, Math.max(1, items.length)) }}>
          <Card sx={{ height: '100%' }}>
            <CardContent>
              <Typography variant="caption" color="text.secondary">{s.label}</Typography>
              <Typography variant="h5" component="div">{s.value}</Typography>
              {s.progress !== undefined && (
                <LinearProgress variant="determinate" value={Math.min(100, Math.max(0, s.progress))} color={s.progress > 100 ? 'error' : 'primary'} sx={{ mt: 1, height: 6, borderRadius: 3 }} />
              )}
              {s.hint && <Typography variant="caption" color="text.secondary" component="div" sx={{ mt: 0.5 }}>{s.hint}</Typography>}
            </CardContent>
          </Card>
        </Grid>
      ))}
    </Grid>
  );
}
