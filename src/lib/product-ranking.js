// Product ranking for the admin "Productos" report: revenue, units and profit per product.
import { getSaleLineCosts, getUncostedItems } from './sale-cost'

// Why a row has revenue without a known cost. 'missing': the product is no longer in the catalog.
export const UNCOSTED_REASON = Object.freeze({
  PRODUCT: 'product',
  COMBO: 'combo',
  QUICK: 'quick',
  MISSING: 'missing',
})

export const UNCOSTED_BADGES = {
  [UNCOSTED_REASON.PRODUCT]: { label: 'Sin costo', hint: 'Cargale el costo al producto.' },
  [UNCOSTED_REASON.COMBO]: { label: 'Combo incompleto', hint: 'Falta el costo de algún componente del combo.' },
  [UNCOSTED_REASON.QUICK]: { label: 'Monto rápido', hint: 'Vendido como monto rápido: no tiene costo.' },
  [UNCOSTED_REASON.MISSING]: { label: 'Producto borrado', hint: 'El producto ya no está en el catálogo.' },
}

export const PARTIAL_UNCOSTED_LABEL = 'Parte sin costo'

const toNumber = (value) => Number(value) || 0

// Catalog products group by id; quick amounts (no product) group by name.
const rowKey = (item) =>
  item?.productId ? `product:${item.productId}` : `quick:${String(item?.name ?? '').trim().toLowerCase()}`

const uncostedReason = (reason, item, productsMap) =>
  reason === UNCOSTED_REASON.PRODUCT && !productsMap?.has(item.productId) ? UNCOSTED_REASON.MISSING : reason

const emptyRow = (key, item) => ({
  key,
  name: String(item?.name ?? '').trim() || 'Monto rápido',
  qty: 0,
  revenue: 0,
  cost: 0,
  uncostedRevenue: 0,
  uncostedReason: null,
})

/**
 * One row per product sold. Profit counts only the lines with a known cost, so a few old
 * sales without cost no longer hide the profit of the rest.
 * @returns {Array<{ key: string, name: string, qty: number, revenue: number, cost: number,
 *   uncostedRevenue: number, uncostedReason: string | null, profit: number,
 *   isFullyUncosted: boolean }>}
 */
export function buildProductRanking(sales, productsMap) {
  const rows = (sales ?? []).reduce((map, sale) => {
    const lineCosts = getSaleLineCosts(sale, productsMap)
    const uncosted = new Map(getUncostedItems(sale, productsMap).map(({ index, reason }) => [index, reason]))

    ;(sale?.items ?? []).forEach((item, index) => {
      const key = rowKey(item)
      // The first line seen names the row (sales arrive newest first)
      const prev = map.get(key) ?? emptyRow(key, item)
      const qty = toNumber(item?.qty) || 1
      const amount = toNumber(item?.price) * qty
      const reason = uncosted.get(index)
      map.set(key, {
        ...prev,
        qty: prev.qty + qty,
        revenue: prev.revenue + amount,
        cost: prev.cost + (reason ? 0 : toNumber(lineCosts[index])),
        uncostedRevenue: prev.uncostedRevenue + (reason ? amount : 0),
        uncostedReason: reason ? uncostedReason(reason, item, productsMap) : prev.uncostedReason,
      })
    })
    return map
  }, new Map())

  return Array.from(rows.values()).map((row) => ({
    ...row,
    profit: row.revenue - row.uncostedRevenue - row.cost,
    isFullyUncosted: row.uncostedRevenue > 0 && row.uncostedRevenue >= row.revenue,
  }))
}

/** Badge text and hint for a ranking row, or null when every sale had a cost. */
export function getUncostedBadge(row) {
  if (!(row?.uncostedRevenue > 0)) return null
  const badge = UNCOSTED_BADGES[row.uncostedReason] ?? UNCOSTED_BADGES[UNCOSTED_REASON.PRODUCT]
  return row.isFullyUncosted ? badge : { label: PARTIAL_UNCOSTED_LABEL, hint: badge.hint }
}
