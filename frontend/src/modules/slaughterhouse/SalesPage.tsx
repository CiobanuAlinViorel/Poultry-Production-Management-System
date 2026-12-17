import { Add } from '@mui/icons-material';
import { Button, Tab, Tabs } from '@mui/material';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { useSearchParams } from 'react-router-dom';
import { apiMessage } from '../../shared/api/errors';
import { useCreateCustomer, useCreateDispatchOrder, useCreateSalesOrder, useCustomers, useDispatchOrders, useSalesOrders } from '../../shared/api/hooks';
import type { Customer, DispatchOrder, SalesOrder } from '../../shared/api/types';
import { useAccess } from '../../shared/auth/useAccess';
import { DataTable, EntityFormDialog, FilterBar, PageHeader, QueryState, StatusChip, formatDate, formatNumber, num, opt, toInstant, useListFilters, type Column } from '../../shared/ui';

type TabKey = 'customers' | 'orders' | 'dispatches';
const WRITE: Record<TabKey, string> = { customers: 'slaughterhouse:customer:write', orders: 'slaughterhouse:sales-order:write', dispatches: 'slaughterhouse:dispatch-order:write' };
const READ: Record<TabKey, string> = { customers: 'slaughterhouse:customer:read', orders: 'slaughterhouse:sales-order:read', dispatches: 'slaughterhouse:dispatch-order:read' };
const ORDER_STATUSES = ['DRAFT', 'CONFIRMED', 'IN_PRODUCTION', 'DISPATCHED', 'CLOSED', 'CANCELLED'];
const DISPATCH_STATUSES = ['PLANNED', 'PICKED', 'DISPATCHED', 'DELIVERED', 'CANCELLED'];

/** Customers, sales orders and dispatch orders of the slaughterhouse (company-wide, not per site). */
export function SalesPage() {
  const { t } = useTranslation('slaughterhouse');
  const [params, setParams] = useSearchParams();
  const tab = (params.get('tab') as TabKey) || 'customers';
  const { can } = useAccess();
  const customers = useCustomers(can(READ.customers));
  const orders = useSalesOrders(can(READ.orders));
  const dispatches = useDispatchOrders(can(READ.dispatches));
  const [dialog, setDialog] = useState<TabKey | null>(null);
  const customerName = (id: string) => { const c = customers.data?.find((x) => x.id === id); return c ? `${c.code}${c.name ? ` — ${c.name}` : ''}` : id; };
  const tabs = (Object.keys(READ) as TabKey[]).filter((k) => can(READ[k]));
  const current = tabs.includes(tab) ? tab : (tabs[0] ?? 'customers');

  return (
    <>
      <PageHeader title={t('salesTitle')} subtitle={t('salesSubtitle')}
        actions={can(WRITE[current]) && <Button variant="contained" startIcon={<Add />} onClick={() => setDialog(current)}>{t(`new.${current}`)}</Button>} />
      <Tabs value={current} onChange={(_, v: TabKey) => setParams({ tab: v })} sx={{ mb: 2 }}>
        {tabs.includes('customers') && <Tab value="customers" label={`${t('customers')} (${customers.data?.length ?? 0})`} />}
        {tabs.includes('orders') && <Tab value="orders" label={`${t('salesOrders')} (${orders.data?.length ?? 0})`} />}
        {tabs.includes('dispatches') && <Tab value="dispatches" label={`${t('dispatchOrders')} (${dispatches.data?.length ?? 0})`} />}
      </Tabs>
      {current === 'customers' && <QueryState isLoading={customers.isLoading} isError={customers.isError}><CustomersTab rows={customers.data ?? []} /></QueryState>}
      {current === 'orders' && <QueryState isLoading={orders.isLoading} isError={orders.isError}><OrdersTab rows={orders.data ?? []} customers={customers.data ?? []} customerName={customerName} /></QueryState>}
      {current === 'dispatches' && <QueryState isLoading={dispatches.isLoading} isError={dispatches.isError}><DispatchesTab rows={dispatches.data ?? []} customers={customers.data ?? []} orders={orders.data ?? []} customerName={customerName} /></QueryState>}
      {dialog === 'customers' && <CustomerDialog onClose={() => setDialog(null)} />}
      {dialog === 'orders' && <OrderDialog customers={customers.data ?? []} onClose={() => setDialog(null)} />}
      {dialog === 'dispatches' && <DispatchDialog customers={customers.data ?? []} orders={orders.data ?? []} onClose={() => setDialog(null)} />}
    </>
  );
}

function CustomersTab({ rows }: { rows: Customer[] }) {
  const { t } = useTranslation('slaughterhouse');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (c) => [c.code, c.name, c.vatNo, c.address] },
    { key: 'active', type: 'select', label: t('status'), options: [{ value: 'true', label: t('active') }, { value: 'false', label: t('inactive') }], value: (c) => String(c.active) },
  ]);
  const columns: Column<Customer>[] = [
    { key: 'code', label: t('code'), render: (c) => c.code },
    { key: 'name', label: t('name'), render: (c) => c.name ?? '—' },
    { key: 'vat', label: t('vatNo'), render: (c) => c.vatNo ?? '—' },
    { key: 'address', label: t('address'), render: (c) => c.address ?? '—' },
    { key: 'status', label: t('status'), render: (c) => <StatusChip value={c.active} label={c.active ? t('active') : t('inactive')} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(c) => c.id} empty={rows.length ? t('noMatches') : t('noCustomers')} /></>;
}

function OrdersTab({ rows, customers, customerName }: { rows: SalesOrder[]; customers: Customer[]; customerName: (id: string) => string }) {
  const { t } = useTranslation('slaughterhouse');
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (o) => [o.orderNo, customerName(o.customerId)] },
    { key: 'status', type: 'select', label: t('status'), options: ORDER_STATUSES.map((s) => ({ value: s, label: t(`orderStatus.${s}`) })), value: (o) => o.status },
    { key: 'customer', type: 'select', label: t('customer'), options: customers.map((c) => ({ value: c.id, label: customerName(c.id) })), value: (o) => o.customerId },
    { key: 'date', type: 'dateRange', label: t('orderDate'), value: (o) => o.orderDate },
  ]);
  const columns: Column<SalesOrder>[] = [
    { key: 'no', label: t('orderNo'), render: (o) => o.orderNo },
    { key: 'customer', label: t('customer'), render: (o) => customerName(o.customerId) },
    { key: 'date', label: t('orderDate'), render: (o) => formatDate(o.orderDate) },
    { key: 'requested', label: t('requestedDate'), render: (o) => formatDate(o.requestedDate) },
    { key: 'status', label: t('status'), render: (o) => <StatusChip value={o.status} label={t(`orderStatus.${o.status}`, { defaultValue: o.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(o) => o.id} empty={rows.length ? t('noMatches') : t('noOrders')} /></>;
}

function DispatchesTab({ rows, customers, orders, customerName }: { rows: DispatchOrder[]; customers: Customer[]; orders: SalesOrder[]; customerName: (id: string) => string }) {
  const { t } = useTranslation('slaughterhouse');
  const orderNo = (id?: string | null) => orders.find((o) => o.id === id)?.orderNo ?? '—';
  const filters = useListFilters(rows, [
    { key: 'q', type: 'search', fields: (d) => [d.orderNo, customerName(d.customerId), orderNo(d.salesOrderId)] },
    { key: 'status', type: 'select', label: t('status'), options: DISPATCH_STATUSES.map((s) => ({ value: s, label: t(`dispatchStatus.${s}`) })), value: (d) => d.status },
    { key: 'customer', type: 'select', label: t('customer'), options: customers.map((c) => ({ value: c.id, label: customerName(c.id) })), value: (d) => d.customerId },
    { key: 'qty', type: 'range', label: t('quantity'), value: (d) => d.quantity },
    { key: 'date', type: 'dateRange', label: t('dispatchDate'), value: (d) => d.dispatchDate },
  ]);
  const columns: Column<DispatchOrder>[] = [
    { key: 'no', label: t('orderNo'), render: (d) => d.orderNo },
    { key: 'customer', label: t('customer'), render: (d) => customerName(d.customerId) },
    { key: 'order', label: t('salesOrder'), render: (d) => orderNo(d.salesOrderId) },
    { key: 'date', label: t('dispatchDate'), render: (d) => formatDate(d.dispatchDate) },
    { key: 'qty', label: t('quantity'), align: 'right', render: (d) => formatNumber(d.quantity) },
    { key: 'status', label: t('status'), render: (d) => <StatusChip value={d.status} label={t(`dispatchStatus.${d.status}`, { defaultValue: d.status })} /> },
  ];
  return <><FilterBar filters={filters} /><DataTable rows={filters.items} columns={columns} rowKey={(d) => d.id} empty={rows.length ? t('noMatches') : t('noDispatches')} /></>;
}

function CustomerDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation('slaughterhouse');
  const create = useCreateCustomer();
  return (
    <EntityFormDialog title={t('new.customers')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'code', label: t('code'), required: true, half: true },
        { key: 'name', label: t('name'), half: true },
        { key: 'vatNo', label: t('vatNo'), half: true },
        { key: 'address', label: t('address'), half: true },
      ]}
      onSubmit={(v, fail) => create.mutate({ code: v.code ?? '', name: opt(v.name), vatNo: opt(v.vatNo), address: opt(v.address) },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function OrderDialog({ customers, onClose }: { customers: Customer[]; onClose: () => void }) {
  const { t } = useTranslation('slaughterhouse');
  const create = useCreateSalesOrder();
  return (
    <EntityFormDialog title={t('new.orders')} onClose={onClose} submitting={create.isPending}
      fields={[
        { key: 'orderNo', label: t('orderNo'), required: true, half: true },
        { key: 'customerId', label: t('customer'), type: 'select', required: true, half: true, options: customers.filter((c) => c.active).map((c) => ({ value: c.id, label: `${c.code}${c.name ? ` — ${c.name}` : ''}` })) },
        { key: 'requestedDate', label: t('requestedDate'), type: 'date' },
      ]}
      onSubmit={(v, fail) => create.mutate({ orderNo: v.orderNo ?? '', customerId: v.customerId ?? '', requestedDate: toInstant(v.requestedDate) },
        { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}

function DispatchDialog({ customers, orders, onClose }: { customers: Customer[]; orders: SalesOrder[]; onClose: () => void }) {
  const { t } = useTranslation('slaughterhouse');
  const create = useCreateDispatchOrder();
  return (
    <EntityFormDialog title={t('new.dispatches')} onClose={onClose} submitting={create.isPending} intro={t('dispatchHelp')}
      fields={[
        { key: 'orderNo', label: t('orderNo'), required: true, half: true },
        { key: 'customerId', label: t('customer'), type: 'select', required: true, half: true, options: customers.filter((c) => c.active).map((c) => ({ value: c.id, label: `${c.code}${c.name ? ` — ${c.name}` : ''}` })) },
        { key: 'salesOrderId', label: t('salesOrder'), type: 'select', half: true, options: orders.filter((o) => o.status !== 'CANCELLED' && o.status !== 'CLOSED').map((o) => ({ value: o.id, label: o.orderNo })) },
        { key: 'dispatchDate', label: t('dispatchDate'), type: 'date', half: true },
        { key: 'quantity', label: t('quantity'), type: 'number' },
      ]}
      onSubmit={(v, fail) => create.mutate({
        orderNo: v.orderNo ?? '', customerId: v.customerId ?? '', salesOrderId: opt(v.salesOrderId), dispatchDate: toInstant(v.dispatchDate), quantity: num(v.quantity),
      }, { onSuccess: onClose, onError: (e) => fail(apiMessage(e) ?? t('createFailed')) })} />
  );
}
