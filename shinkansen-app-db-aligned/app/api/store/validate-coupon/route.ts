/**
 * app/api/store/validate-coupon/route.ts
 *
 * Valida um cupom antes de aplicar no checkout (só exibição).
 * O desconto é aplicado de verdade em create-order, com a mesma validação.
 */

import { NextRequest, NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { validarCupom } from "@/lib/store/coupon"

export async function POST(req: NextRequest) {
  try {
    const { code, subtotal } = await req.json()

    if (!code || typeof subtotal !== "number") {
      return NextResponse.json(
        { ok: false, error: "Dados inválidos." },
        { status: 400 }
      )
    }

    const supabase = await createClient()

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return NextResponse.json({ ok: false, error: "Faça login para usar cupons." }, { status: 401 })
    }

    const r = await validarCupom(supabase, code, subtotal, user.id)
    if (!r.ok) return NextResponse.json({ ok: false, error: r.error })

    return NextResponse.json({
      ok: true,
      coupon: { id: r.coupon.id, code: r.coupon.code, discount: r.coupon.discount },
    })
  } catch {
    return NextResponse.json(
      { ok: false, error: "Erro ao validar cupom." },
      { status: 500 }
    )
  }
}
