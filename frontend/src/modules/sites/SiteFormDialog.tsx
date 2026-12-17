import { FormControlLabel, Switch, TextField } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { apiMessage } from '../../shared/api/errors';
import { useSaveSite, type SiteModule } from '../../shared/api/hooks';
import { CountyField, FormDialog } from '../../shared/ui';
import { SITE_MODULES, type AnySite } from './siteModules';

/** Create or edit any site (farm, breeder site, hatchery, slaughterhouse); editing also allows deactivating it. */
export function SiteFormDialog({ module, site, onClose }: { module: SiteModule; site?: AnySite; onClose: () => void }) {
  const { t } = useTranslation('sites');
  const cfg = SITE_MODULES[module];
  const save = useSaveSite(module);
  const extraKey = cfg.extraField?.key;
  const initialExtra = extraKey && site ? (site as unknown as Record<string, number | null | undefined>)[extraKey] : undefined;
  const [f, setF] = useState({
    code: site?.code ?? '', name: site?.name ?? '', address: site?.address ?? '', county: site?.county ?? '',
    extra: initialExtra != null ? String(initialExtra) : '', active: site?.active ?? true,
  });
  const [error, setError] = useState<string | null>(null);
  const submit = () => {
    if (!f.code.trim() || (cfg.nameRequired && !f.name.trim()) || (cfg.extraField?.required && f.extra === '')) { setError(t('requiredFields')); return; }
    setError(null);
    const body: Record<string, unknown> = { code: f.code.trim(), name: f.name.trim() || undefined, address: f.address.trim() || undefined, county: f.county || undefined, active: f.active };
    if (extraKey) body[extraKey] = f.extra === '' ? undefined : Number(f.extra);
    save.mutate({ id: site?.id, body }, { onSuccess: onClose, onError: (e) => setError(apiMessage(e) ?? t('createFailed')) });
  };
  return (
    <FormDialog open title={site ? t('editSite') : t(`${module}.new`)} onClose={onClose} onSubmit={submit} submitting={save.isPending} error={error}>
      <TextField required label={t('code')} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} autoFocus />
      <TextField required={cfg.nameRequired} label={t('name')} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
      <TextField label={t('address')} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
      <CountyField label={t('county')} value={f.county} onChange={(county) => setF({ ...f, county })} />
      {extraKey && (
        <TextField required={cfg.extraField?.required} type="number" label={t(extraKey)} value={f.extra} onChange={(e) => setF({ ...f, extra: e.target.value })}
          helperText={t(`${extraKey}Help`)} slotProps={{ htmlInput: { min: 0 } }} />
      )}
      {site && (
        <FormControlLabel control={<Switch checked={f.active} onChange={(e) => setF({ ...f, active: e.target.checked })} />}
          label={f.active ? t('active') : t('inactiveHelp')} />
      )}
    </FormDialog>
  );
}
