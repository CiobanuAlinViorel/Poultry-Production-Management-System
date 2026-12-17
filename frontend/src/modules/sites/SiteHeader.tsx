import { ArrowBack, Edit } from '@mui/icons-material';
import { Button, Stack } from '@mui/material';
import { useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { useNavigate } from 'react-router-dom';
import type { SiteModule } from '../../shared/api/hooks';
import { useAccess } from '../../shared/auth/useAccess';
import { PageHeader, StatusChip } from '../../shared/ui';
import { SiteFormDialog } from './SiteFormDialog';
import { SITE_MODULES, siteSubtitle, siteTitle, type AnySite } from './siteModules';

/** Title bar of a site workspace: name, code · county · address, status, back and (when allowed) edit. */
export function SiteHeader({ module, site, actions }: { module: SiteModule; site?: AnySite; actions?: ReactNode }) {
  const { t } = useTranslation('sites');
  const { t: tc } = useTranslation();
  const navigate = useNavigate();
  const { canAt } = useAccess();
  const cfg = SITE_MODULES[module];
  const [editing, setEditing] = useState(false);
  return (
    <>
      <PageHeader
        title={<Stack direction="row" spacing={1} alignItems="center" component="span">
          <span>{siteTitle(site) || t(`${module}.title`)}</span>
          {site && <StatusChip value={site.active} label={site.active ? t('active') : t('inactive')} />}
        </Stack>}
        subtitle={siteSubtitle(site)}
        actions={<>
          <Button startIcon={<ArrowBack />} onClick={() => navigate(cfg.basePath)}>{tc('back')}</Button>
          {site && canAt(cfg.writePerm, cfg.scopeType, site.id) && <Button variant="outlined" startIcon={<Edit />} onClick={() => setEditing(true)}>{t('editSite')}</Button>}
          {actions}
        </>} />
      {editing && site && <SiteFormDialog module={module} site={site} onClose={() => setEditing(false)} />}
    </>
  );
}
