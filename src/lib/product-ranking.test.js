import { describe, it, expect } from 'vitest'
import { buildProductsMap } from './sale-cost'
import { PARTIAL_UNCOSTED_LABEL, buildProductRanking, getUncostedBadge } from './product-ranking'

const PRODUCTS = [
  { id: 'fernet', name: 'Promo Fernet', cost: 5000, price: 8000, isCombo: true },
  { id: 'alfajor', name: 'Alfajor', cost: 0, price: 200 },
]
const MAP = buildProductsMap(PRODUCTS)

const sale = (items) => ({ total: items.reduce((s, i) => s + i.price * i.qty, 0), items })
const byName = (rows, name) => rows.filter((r) => r.name === name)

describe('buildProductRanking', () => {
  it('una venta vieja que ya tiene costo en el catálogo no marca la fila sin costo', () => {
    const rows = buildProductRanking(
      [
        sale([{ productId: 'fernet', name: 'Promo Fernet', price: 8000, qty: 1, cost: 5000 }]),
        // Vendida cuando el combo no tenía costo: hoy toma el costo del catálogo
        sale([{ productId: 'fernet', name: 'Promo Fernet', price: 8000, qty: 1, cost: 0 }]),
      ],
      MAP,
    )
    const [fernet] = rows
    expect(fernet).toMatchObject({ revenue: 16000, cost: 10000, uncostedRevenue: 0, profit: 6000 })
    expect(getUncostedBadge(fernet)).toBeNull()
  })

  it('separa el monto rápido con el mismo nombre en su propia fila', () => {
    const rows = buildProductRanking(
      [
        sale([{ productId: 'fernet', name: 'Promo Fernet', price: 8000, qty: 1, cost: 5000 }]),
        sale([{ name: 'Promo Fernet', price: 7000, qty: 1 }]),
      ],
      MAP,
    )
    const [product, quick] = byName(rows, 'Promo Fernet')
    expect(getUncostedBadge(product)).toBeNull()
    expect(product.profit).toBe(3000)
    expect(getUncostedBadge(quick)?.label).toBe('Monto rápido')
  })

  it('calcula la ganancia solo con las líneas que tienen costo y avisa que una parte no lo tiene', () => {
    const rows = buildProductRanking(
      [
        sale([{ productId: 'gone', name: 'Viejo', price: 100, qty: 1, cost: 60 }]),
        sale([{ productId: 'gone', name: 'Viejo', price: 100, qty: 1, cost: 0 }]),
      ],
      MAP,
    )
    const [row] = rows
    expect(row).toMatchObject({ revenue: 200, uncostedRevenue: 100, cost: 60, profit: 40, isFullyUncosted: false })
    expect(getUncostedBadge(row).label).toBe(PARTIAL_UNCOSTED_LABEL)
  })

  it('indica el motivo cuando ninguna venta tiene costo', () => {
    const rows = buildProductRanking(
      [
        sale([{ productId: 'alfajor', name: 'Alfajor', price: 200, qty: 2, cost: 0 }]),
        sale([{ productId: 'gone', name: 'Borrado', price: 100, qty: 1, cost: 0 }]),
      ],
      MAP,
    )
    expect(getUncostedBadge(byName(rows, 'Alfajor')[0]).label).toBe('Sin costo')
    expect(getUncostedBadge(byName(rows, 'Borrado')[0]).label).toBe('Producto borrado')
    expect(byName(rows, 'Alfajor')[0]).toMatchObject({ isFullyUncosted: true, profit: 0 })
  })
})
