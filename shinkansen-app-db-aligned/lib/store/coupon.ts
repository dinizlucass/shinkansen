/**
 * lib/store/coupon.ts
 *
 * Validação de cupom da loja — usada no checkout (validate-coupon) e na
 * criação do pedido (create-order), que é quem de fato aplica o desconto.
 * Checa: ativo, expirado, usos globais, valor mínimo, uso por cliente.
 */

import type { SupabaseClient } from "@supabase/supabase-js"

export type CupomValido = { id: string; code: string; discount: number; uses_count: number }

export async function validarCupom(
  supabase: SupabaseClient,
  code: string,
  subtotal: number,
  userId: string,
): Promise<{ ok: true; coupon: CupomValido } | { ok: false; error: string }> {
  const { data: coupon, error } = await supabase
    .from("coupons")
    .select("id, code, discount, min_order, max_uses, uses_count, active, one_per_client, expires_at")
    .eq("code", code)
    .single()

  if (error || !coupon) return { ok: false, error: "Cupom não encontrado." }
  if (!coupon.active) return { ok: false, error: "Cupom inativo." }
  if (coupon.expires_at && new Date(coupon.expires_at) < new Date()) {
    return { ok: false, error: "Cupom expirado." }
  }
  if (coupon.max_uses !== null && coupon.uses_count >= coupon.max_uses) {
    return { ok: false, error: "Cupom esgotado." }
  }
  if (subtotal < Number(coupon.min_order ?? 0)) {
    return {
      ok: false,
      error: `Valor mínimo de ${Number(coupon.min_order).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })} para este cupom.`,
    }
  }

  if (coupon.one_per_client) {
    const { count } = await supabase
      .from("store_orders")
      .select("id", { count: "exact", head: true })
      .eq("client_id", userId)
      .eq("coupon_id", coupon.id)
      .neq("status", "cancelado")
    if (count && count > 0) return { ok: false, error: "Você já usou este cupom." }
  }

  return {
    ok: true,
    coupon: {
      id: coupon.id,
      code: coupon.code,
      discount: Number(coupon.discount),
      uses_count: coupon.uses_count ?? 0,
    },
  }
}
