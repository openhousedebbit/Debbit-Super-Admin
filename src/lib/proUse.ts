import type { ProBusinessUse, ProDistributionCounts, ProShopRow, ProTransportCounts, ProUse } from '../types'

// How each Pro shop uses the transport side (Shipments) and the distributor side (van sales, visits) of debbit Pro.
// From the gateway's `use` figures (debbitOG docs/SUPER-ADMIN-API.md): counts and switches only.

const some = (use: ProUse | null | undefined, test: (b: ProBusinessUse) => boolean) => !!use?.businesses.some(test)
/** Whether a business on the site chose this kind (debbit Pro, Admin, Kind of business). */
export const chose = (use: ProUse | null | undefined, kind: string) => some(use, b => b.type === kind)

export const TRANSPORT_ROWS: { key: keyof ProTransportCounts; label: string }[] = [
  { key: 'shipments', label: 'Shipments booked' },
  { key: 'consignment_notes', label: 'Consignment notes (LR)' },
  { key: 'loads', label: 'Loads' },
  { key: 'on_a_truck', label: 'Shipments put on a truck' },
  { key: 'trips', label: 'Trips with shipments' },
  { key: 'delivered', label: 'Shipments delivered' },
  { key: 'freight_bills', label: 'Freight bills issued' },
  { key: 'driver_money', label: 'Driver advances and settlements' },
  { key: 'booking_requests', label: 'Booking requests from customers' },
]
export const DISTRIBUTION_ROWS: { key: keyof ProDistributionCounts; label: string }[] = [
  { key: 'sales_orders', label: 'Sales orders' },
  { key: 'deliveries', label: 'Deliveries' },
  { key: 'delivery_trips', label: 'Delivery trips' },
  { key: 'van_loads', label: 'Van loads' },
  { key: 'van_sales', label: 'Van sales' },
  { key: 'visits', label: 'Customer visits made' },
  { key: 'cheques', label: 'Post-dated cheques' },
]

/** Set up as a transport business: it chose that kind, or switched Shipments on. */
export const isTransport = (use: ProUse | null | undefined) => some(use, b => b.type === 'transport' || !!b.shipments)
/** Set up as a distributor: it chose wholesale or LPG, or switched van sales on. */
export const isDistributor = (use: ProUse | null | undefined) => some(use, b => b.type === 'wholesale' || b.type === 'lpg' || !!b.van_sales)

/** Short words for lists: what the shop is and what it uses, for example Pharmacy, or Transport and Distributor. */
export function kinds(row: ProShopRow): string[] {
  const use = row.figures?.use
  return [...(isTransport(use) ? ['Transport'] : []), ...(isDistributor(use) ? ['Distributor'] : []),
    ...(chose(use, 'shop') ? ['Shop'] : []), ...(chose(use, 'pharmacy') ? ['Pharmacy'] : []), ...(chose(use, 'dental') ? ['Dental'] : [])]
}
