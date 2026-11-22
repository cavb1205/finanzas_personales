import { NextRequest, NextResponse } from "next/server";
import { cashLedgerRepository } from "@/lib/finance";
import { getTreasuryDashboardSummary } from "@/lib/finance/cash-reconciliation";
import { getBusetaSnapshot } from "@/lib/finance/busetas";
import { loansRepository } from "@/lib/loans/repository";
import { realEstateRepository } from "@/lib/real-estate/repository";
import { agentTokenMatches, currentMonthKey, parseLimit, parseMonthParam, toIsoDate } from "@/lib/agent-api";
import type { CashTransaction } from "@/lib/finance/types";

/**
 * API de SOLO LECTURA para agentes (Jarvis a través de n8n).
 * - Sólo exporta GET: cualquier otro método responde 405.
 * - Autenticación: Authorization: Bearer <MICAJA_AGENT_TOKEN> (distinto de la sesión web).
 * - Devuelve datos resumidos, sin rowIndex/rawRow ni otros campos internos.
 *
 * Recursos:
 *   /api/agent/resumen
 *   /api/agent/movimientos?caja=chile|colombia&desde=YYYY-MM-DD&hasta=YYYY-MM-DD&buscar=texto&limite=50
 *   /api/agent/busetas?mes=YYYY-MM
 *   /api/agent/prestamos
 *   /api/agent/inmueble
 */
export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Params = { params: Promise<{ recurso: string }> };

const NO_STORE = { "Cache-Control": "no-store" };

function json(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: NO_STORE });
}

function mapTransaction(transaction: CashTransaction) {
  return {
    fecha: toIsoDate(transaction.fecha) ?? transaction.fecha,
    categoria: transaction.categoria,
    descripcion: transaction.descripcion,
    ingreso: transaction.ingreso,
    gasto: transaction.gasto,
    ...(transaction.walletName ? { bolsillo: transaction.walletName } : {}),
  };
}

function monthTotals(transactions: CashTransaction[], month: string) {
  const inMonth = transactions.filter((transaction) => toIsoDate(transaction.fecha)?.startsWith(month));
  const ingresos = inMonth.reduce((sum, transaction) => sum + transaction.ingreso, 0);
  const gastos = inMonth.reduce((sum, transaction) => sum + transaction.gasto, 0);
  return { mes: month, ingresos, gastos, saldo: ingresos - gastos, movimientos: inMonth.length };
}

async function resumen() {
  const [chile, colombia, treasury, loans, inmueble, busetas] = await Promise.all([
    cashLedgerRepository.getCashLedger("chile"),
    cashLedgerRepository.getCashLedger("colombia"),
    getTreasuryDashboardSummary(),
    loansRepository.getLedger(),
    realEstateRepository.getOverview(),
    getBusetaSnapshot(),
  ]);
  const chileMonth = currentMonthKey("America/Santiago");
  const colombiaMonth = currentMonthKey("America/Bogota");
  const busetasMonth = busetas.entries.filter((entry) => entry.status === "confirmed" && toIsoDate(entry.fecha)?.startsWith(colombiaMonth));

  return {
    generadoEn: new Date().toISOString(),
    cajaChile: { moneda: "CLP", ...monthTotals(chile.transactions, chileMonth) },
    cuadreCaja: {
      moneda: "CLP",
      disponibleNetoParaPrestar: treasury.netLendable,
      disponibleBrutoParaPrestar: treasury.immediatelyLendable,
      sueldosPendientes: treasury.unpaidPayroll,
      diferenciaContraSistema: treasury.differenceAgainstSystem,
    },
    cajaColombia: {
      moneda: "COP",
      disponible: colombia.availableBalance,
      saldoAl: colombia.balanceAsOf,
      bolsillos: colombia.walletBalances.map((wallet) => ({ nombre: wallet.name, tipo: wallet.walletType, saldo: wallet.balance })),
      flujoMes: monthTotals(colombia.transactions, colombiaMonth),
    },
    busetas: {
      moneda: "COP",
      mes: colombiaMonth,
      netoConfirmado: busetasMonth.reduce((sum, entry) => sum + entry.netoTotal, 0),
      reportesConfirmados: busetasMonth.length,
      reportesPendientesDeRevision: busetas.pendingCount,
    },
    prestamos: {
      moneda: "COP",
      totalPorCobrar: loans.totalPorCobrar,
      totalPorPagar: loans.totalPorPagar,
      personasActivas: loans.personasActivas,
    },
    inmueble: inmueble
      ? {
          moneda: "COP",
          proyecto: inmueble.project.name,
          avanceCuotaInicialPct: Number(inmueble.progressInitial.toFixed(1)),
          pagado: inmueble.totalPaid,
          faltaCuotaInicial: inmueble.remainingInitial,
          vencido: inmueble.overdueAmount,
          proximaCuota: inmueble.nextInstallment
            ? { vence: inmueble.nextInstallment.dueOn, monto: inmueble.nextInstallment.remainingAmount }
            : null,
        }
      : null,
  };
}

async function movimientos(searchParams: URLSearchParams) {
  const caja = searchParams.get("caja");
  if (caja !== "chile" && caja !== "colombia") return { error: "Parámetro caja debe ser chile o colombia", status: 400 } as const;
  const desde = toIsoDate(searchParams.get("desde"));
  const hasta = toIsoDate(searchParams.get("hasta"));
  const buscar = searchParams.get("buscar")?.trim().toLowerCase() ?? "";
  const limite = parseLimit(searchParams.get("limite"));

  const ledger = await cashLedgerRepository.getCashLedger(caja);
  const filtrados = ledger.transactions
    .map(mapTransaction)
    .filter((transaction) => (!desde || transaction.fecha >= desde) && (!hasta || transaction.fecha <= hasta))
    .filter((transaction) => !buscar || `${transaction.categoria} ${transaction.descripcion}`.toLowerCase().includes(buscar))
    .sort((left, right) => right.fecha.localeCompare(left.fecha));

  return {
    caja,
    moneda: caja === "chile" ? "CLP" : "COP",
    filtros: { desde, hasta, buscar: buscar || null },
    totalCoincidencias: filtrados.length,
    totales: {
      ingresos: filtrados.reduce((sum, transaction) => sum + transaction.ingreso, 0),
      gastos: filtrados.reduce((sum, transaction) => sum + transaction.gasto, 0),
    },
    movimientos: filtrados.slice(0, limite),
  };
}

async function busetas(searchParams: URLSearchParams) {
  const mes = parseMonthParam(searchParams.get("mes")) ?? currentMonthKey("America/Bogota");
  const snapshot = await getBusetaSnapshot();
  const entradas = snapshot.entries.filter((entry) => toIsoDate(entry.fecha)?.startsWith(mes));
  const confirmadas = entradas.filter((entry) => entry.status === "confirmed");
  return {
    moneda: "COP",
    mes,
    bruto: confirmadas.reduce((sum, entry) => sum + entry.brutoTotal, 0),
    gastos: confirmadas.reduce((sum, entry) => sum + entry.totalGastos, 0),
    neto: confirmadas.reduce((sum, entry) => sum + entry.netoTotal, 0),
    reportesConfirmados: confirmadas.length,
    reportesPendientesDeRevision: entradas.length - confirmadas.length,
    historicoMensual: snapshot.monthly.slice(-6),
    reportes: entradas.map((entry) => ({
      fecha: toIsoDate(entry.fecha) ?? entry.fecha,
      tipo: entry.entryType,
      buseta: entry.buseta,
      ruta: entry.ruta,
      pasajeros: entry.pasajeros,
      bruto: entry.brutoTotal,
      gastos: entry.totalGastos,
      neto: entry.netoTotal,
      estado: entry.status,
      nota: entry.nota,
    })),
  };
}

async function prestamos() {
  const ledger = await loansRepository.getLedger();
  return {
    moneda: "COP",
    totalPorCobrar: ledger.totalPorCobrar,
    totalPorPagar: ledger.totalPorPagar,
    flujoNeto: ledger.flujoNeto,
    personas: ledger.resumen
      .filter((person) => person.saldoPendiente !== 0)
      .map((person) => ({
        persona: person.persona,
        relacion: person.direction === "receivable" ? "me debe" : "yo debo",
        prestado: person.totalPrestado,
        abonado: person.totalAbonado,
        saldoPendiente: person.saldoPendiente,
      })),
  };
}

async function inmueble() {
  const overview = await realEstateRepository.getOverview();
  if (!overview) return { inmueble: null };
  return {
    moneda: overview.project.currencyCode,
    proyecto: overview.project.name,
    ciudad: overview.project.city,
    estado: overview.project.status,
    avanceCuotaInicialPct: Number(overview.progressInitial.toFixed(1)),
    totalCuotaInicial: overview.totalScheduledInitial,
    pagado: overview.totalPaid,
    falta: overview.remainingInitial,
    vencido: overview.overdueAmount,
    proximos30Dias: overview.upcoming30Amount,
    cuotas: overview.installments.map((installment) => ({
      numero: installment.number,
      etiqueta: installment.label,
      vence: installment.dueOn,
      monto: installment.scheduledAmount,
      pagado: installment.paidAmount,
      pendiente: installment.remainingAmount,
      estado: installment.status,
    })),
    alDia: overview.asOf,
  };
}

export async function GET(request: NextRequest, { params }: Params) {
  if (!agentTokenMatches(request.headers.get("authorization"))) {
    return json({ error: "No autorizado" }, 401);
  }

  const { recurso } = await params;
  const { searchParams } = request.nextUrl;

  try {
    switch (recurso) {
      case "resumen":
        return json(await resumen());
      case "movimientos": {
        const result = await movimientos(searchParams);
        return "status" in result ? json({ error: result.error }, result.status) : json(result);
      }
      case "busetas":
        return json(await busetas(searchParams));
      case "prestamos":
        return json(await prestamos());
      case "inmueble":
        return json(await inmueble());
      default:
        return json({ error: "Recurso no encontrado", recursos: ["resumen", "movimientos", "busetas", "prestamos", "inmueble"] }, 404);
    }
  } catch (error) {
    console.error("[api/agent] error", recurso, error);
    return json({ error: "Error interno al leer los datos" }, 500);
  }
}
