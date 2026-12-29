import { addDias, addMeses, diaNoMes, diaUtil, diasNoMes, diffDias, fechamentoFatura, fimMes, inicioFatura, inicioMes, mesFatura, mesesEntre } from './datas';
import { pct, soma } from './formato';
import { normalizar } from './texto';
import {
  Beneficio, Cartao, Categoria, ContaMes, Frequencia, Gasto, Orcamento, OrcamentoFechado, OrcamentoValor, Pagamento, Recorrencia, UsoBeneficio,
} from './models';

export const ativaNoMes = (r: { ativo: boolean; inicio: string; fim: string | null }, mes: string) =>
  r.ativo && inicioMes(r.inicio) <= mes && (!r.fim || inicioMes(r.fim) >= mes);

export const noMes = (data: string, mes: string) => data >= mes && data <= fimMes(mes);

/**
 * Mês em que o gasto aparece. No cartão que fecha nos últimos 7 dias do mês, compra do dia do fechamento
 * até o fim do mês (e parcela que o Nubank data no fechamento) conta no mês seguinte, junto com o resto do ciclo.
 */
export function mesDoGasto(g: Pick<Gasto, 'data' | 'forma' | 'cartao_id' | 'fatura_mes'>, cartoes: Cartao[]) {
  const m = inicioMes(g.data);
  const c = g.forma === 'cartao' && g.fatura_mes ? cartoes.find((x) => x.id === g.cartao_id) : undefined;
  if (!c) return m;
  const ini = inicioFatura(g.fatura_mes!, c);
  return g.data >= ini && inicioMes(ini) === m && diffDias(ini, fimMes(ini)) < 7 ? addMeses(m, 1) : m;
}

/** Data em que a entrada fixa do mês cai: dia fixo ou N-ésimo dia útil, no mês ou no seguinte */
export function dataEntrada(r: Pick<Recorrencia, 'dia' | 'dia_util' | 'paga_mes_anterior'>, mes: string) {
  const m = r.paga_mes_anterior ? addMeses(mes, 1) : mes;
  return r.dia_util ? diaUtil(m, r.dia) : diaNoMes(m, r.dia);
}

/** Contas fixas no cartão: uma cobrança por fatura; inicio/fim são meses de fatura. Valor do mês (pagamento sem baixa) vale sobre o cadastro/média. */
export function fixasNaFatura(mes: string, cartao: Cartao, recorrencias: Recorrencia[], pagamentos: Pick<Pagamento, 'tipo' | 'ref_id' | 'mes' | 'valor'>[] = []) {
  return recorrencias
    .filter((r) => r.tipo === 'conta' && r.cartao_id === cartao.id && ativaNoMes(r, mes))
    .map((r) => {
      const p = pagamentos.find((x) => x.tipo === 'recorrencia' && x.ref_id === r.id && x.mes === mes);
      return { id: `${r.id}-${mes}`, rec: r, descricao: r.descricao, valor: p?.valor ?? r.valor, data: diaNoMes(mes, cartao.vencimento_dia), fixa: true, informado: !!p };
    });
}

/** Mês da fatura que entra nas contas do mês */
export const faturaDoMes = (mes: string, c: Cartao) => (c.paga_mes_anterior ? addMeses(mes, 1) : mes);

export function contasDoMes(
  mes: string,
  recorrencias: Recorrencia[],
  cartoes: Cartao[],
  gastos: Gasto[],
  pagamentos: Pagamento[],
  categorias: Map<string, Categoria>,
): ContaMes[] {
  const pago = (tipo: string, id: string, m = mes) =>
    pagamentos.find((p) => p.tipo === tipo && p.ref_id === id && p.mes === m) ?? null;

  // paga com o salário do mês anterior: no mês entra a conta que vence no mês seguinte
  const mesConta = (r: Recorrencia) => (r.paga_mes_anterior ? addMeses(mes, 1) : mes);
  const fixas: ContaMes[] = recorrencias
    .filter((r) => r.tipo === 'conta' && !cartoes.some((c) => c.id === r.cartao_id) && ativaNoMes(r, mesConta(r)))
    .map((r) => {
      const m = mesConta(r);
      const c = r.categoria_id ? categorias.get(r.categoria_id) : undefined;
      const reg = pago('recorrencia', r.id, m);
      const p = reg?.pago_em ? reg : null;
      return {
        tipo: 'recorrencia',
        ref_id: r.id,
        descricao: r.descricao,
        icone: c?.icone ?? 'receipt_long',
        cor: c?.cor ?? '#64748b',
        vencimento: diaNoMes(m, r.dia),
        mes: m,
        valor: reg?.valor ?? r.valor,
        pago: p,
        media: r.variavel && !reg,
        informado: p ? null : reg,
        recebimento_id: r.recebimento_id ?? null,
        beneficio_id: r.beneficio_id,
      };
    });

  const faturas: ContaMes[] = cartoes
    .map((c) => {
      const fm = faturaDoMes(mes, c);
      const anterior = pago('fatura', c.id, addMeses(fm, -1))?.resto ?? 0;
      const total =
        soma(gastos.filter((g) => g.cartao_id === c.id && g.fatura_mes === fm), (g) => g.valor) +
        soma(fixasNaFatura(fm, c, recorrencias, pagamentos), (f) => f.valor) +
        anterior;
      const p = pago('fatura', c.id, fm);
      return {
        tipo: 'fatura' as const,
        ref_id: c.id,
        descricao: `Fatura ${c.nome}`,
        recebimento_id: c.recebimento_id ?? null,
        icone: 'credit_card',
        cor: c.cor,
        vencimento: diaNoMes(fm, c.vencimento_dia),
        mes: fm,
        valor: p?.valor ?? total,
        pago: p,
        anterior,
      };
    })
    .filter((f) => f.valor > 0);

  // parcela fora do cartão já é gasto à vista na data; aqui só aparece como conta a pagar no vencimento
  const parcelas: ContaMes[] = gastos
    .filter((g) => g.parcelamento_id && g.parcela != null && g.forma === 'debito' && noMes(g.data, mes))
    .map((g) => {
      const c = g.categoria_id ? categorias.get(g.categoria_id) : undefined;
      return {
        tipo: 'parcela' as const,
        ref_id: g.id,
        descricao: g.descricao,
        icone: c?.icone ?? 'event_repeat',
        cor: c?.cor ?? '#64748b',
        vencimento: g.data,
        mes,
        valor: g.valor,
        pago: pago('parcela', g.id),
      };
    });

  return [...fixas, ...faturas, ...parcelas].sort((a, b) => a.vencimento.localeCompare(b.vencimento));
}

export interface Recebimento {
  /** data em que cai; mes = mês das entradas e das contas */
  data: string;
  mes: string;
  dia: number;
  util: boolean;
  nome: string;
  /** entradas fixas do grupo (para o "Paga com") */
  ids: string[];
  recebe: number;
  contas: ContaMes[];
  total: number;
  aPagar: number;
  /** orçamentos com reserva que caem neste recebimento */
  reservas: { orcamento_id: string; nome: string; valor: number }[];
  reservado: number;
  sobra: number;
}

/** Reserva de orçamento distribuída no mês (ver reservasPorDia) */
export interface ReservaDia {
  dia: number;
  valor: number;
  orcamento_id: string;
  nome: string;
  /** dia do vencimento da fatura, mesmo quando vence no mês seguinte */
  vence?: number;
}

/** Entradas fixas que podem pagar contas ("Paga com"), com rótulo "Salário · 5º dia útil" */
export function opcoesRecebimento(recorrencias: Recorrencia[], mes: string) {
  return recorrencias
    .filter((r) => r.tipo === 'entrada' && r.ativo && (!r.fim || inicioMes(r.fim) >= mes))
    .sort((a, b) => a.dia - b.dia)
    .map((r) => ({ id: r.id, nome: `${r.descricao} · ${r.dia_util ? `${r.dia}º dia útil` : `dia ${r.dia}`}` }));
}

/** A entrada e as versões que vieram de reajustes dela: o "Paga com" aponta sempre para a mais nova */
function versoes(id: string, recorrencias: Pick<Recorrencia, 'id' | 'reajuste_de'>[]) {
  const l = [id];
  for (let i = 0; i < l.length; i++) for (const r of recorrencias) if (r.reajuste_de === l[i] && !l.includes(r.id)) l.push(r.id);
  return l;
}

/**
 * Contas por recebimento das entradas fixas (ex.: vale dia 20 e salário no 5º dia útil do mês seguinte).
 * Cada conta fica com a entrada de maior `dia` até o dia do vencimento; antes da primeira, com a última.
 * Contas pagas com benefício ficam de fora. Menos de duas datas de recebimento: lista vazia.
 */
export function porRecebimento(
  mes: string,
  contas: ContaMes[],
  recorrencias: Recorrencia[],
  pagamentos: Pagamento[],
  reservas: ReservaDia[] = [],
): Recebimento[] {
  const datas = new Map<string, Recorrencia[]>();
  for (const r of recorrencias.filter((r) => r.tipo === 'entrada' && ativaNoMes(r, mes))) {
    const d = dataEntrada(r, mes);
    datas.set(d, [...(datas.get(d) ?? []), r]);
  }
  if (datas.size < 2) return [];
  const grupos = [...datas.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([data, es]) => ({
      data,
      mes,
      dia: es[0].dia,
      util: !!es[0].dia_util,
      nome: es.map((e) => e.descricao).join(' + '),
      ids: es.flatMap((e) => versoes(e.id, recorrencias)),
      recebe: soma(es, (e) => pagamentos.find((p) => p.ref_id === e.id && p.mes === mes)?.valor ?? e.valor),
      contas: [] as ContaMes[],
      res: new Map<string, { nome: string; valor: number }>(),
    }));
  const porDia = [...grupos].sort((a, b) => a.dia - b.dia);
  const grupo = (dia: number) => {
    let g = porDia[porDia.length - 1];
    for (const x of porDia) if (x.dia <= dia) g = x;
    return g;
  };
  // "Paga com" escolhido vence; sem ele (ou entrada fora do mês), pelo dia do vencimento
  for (const c of contas) {
    if (c.beneficio_id) continue;
    (grupos.find((g) => c.recebimento_id && g.ids.includes(c.recebimento_id)) ?? grupo(+c.vencimento.slice(8))).contas.push(c);
  }
  for (const r of reservas) {
    const g = grupo(r.vence ?? r.dia);
    const a = g.res.get(r.orcamento_id) ?? { nome: r.nome, valor: 0 };
    a.valor += r.valor;
    g.res.set(r.orcamento_id, a);
  }
  return grupos.map(({ res, ...g }) => {
    const total = soma(g.contas, (c) => c.valor);
    const lista = [...res.entries()].map(([orcamento_id, a]) => ({ orcamento_id, nome: a.nome, valor: Math.round(a.valor * 100) / 100 }));
    const reservado = soma(lista, (r) => r.valor);
    return { ...g, total, aPagar: soma(g.contas.filter((c) => !c.pago), (c) => c.valor), reservas: lista, reservado, sobra: g.recebe - total - reservado };
  });
}

/** Sobra prevista do mês contra a meta (% das entradas); sem meta ou sem entradas: null */
export function metaSobra(entradas: number, saldo: number, meta: number | null | undefined) {
  if (!meta || entradas <= 0) return null;
  const alvo = Math.round(entradas * meta) / 100;
  const prevista = Math.round((saldo / entradas) * 1000) / 10;
  return { meta, alvo, prevista, falta: Math.max(0, alvo - saldo), ok: saldo >= alvo - 0.005, pct: Math.max(0, Math.min(100, Math.round((saldo / alvo) * 100))) };
}

/** Próxima entrada fixa a partir do dia (do mês anterior, deste ou do seguinte); já recebida (com pagamento no mês dela) fica de fora */
export function proximoRecebimento(dia: string, recorrencias: Recorrencia[], pagamentos: Pagamento[]) {
  const datas = new Map<string, Recorrencia[]>();
  for (const mes of [-1, 0, 1].map((n) => addMeses(inicioMes(dia), n)))
    for (const r of recorrencias) {
      if (r.tipo !== 'entrada' || !ativaNoMes(r, mes) || pagamentos.some((p) => p.ref_id === r.id && p.mes === mes)) continue;
      const d = dataEntrada(r, mes);
      if (d >= dia) datas.set(d, [...(datas.get(d) ?? []), r]);
    }
  const data = [...datas.keys()].sort()[0];
  if (!data) return null;
  const es = datas.get(data)!;
  return { data, dias: diffDias(dia, data), nome: es.map((e) => e.descricao).join(' + '), valor: soma(es, (e) => e.valor) };
}

export interface ResumoMes {
  entradas: number;
  entradasFixas: number;
  entradasAvulsas: number;
  saidas: number;
  avista: number;
  faturas: number;
  contasFixas: number;
  beneficios: number;
  /** limite ainda não gasto dos orçamentos com reserva */
  reservado: number;
  consumo: number;
  saldo: number;
  pago: number;
  aPagar: number;
}

export function resumoMes(
  mes: string,
  gastos: Gasto[],
  entradasAvulsas: number,
  recorrencias: Recorrencia[],
  contas: ContaMes[],
  pagamentos: Pagamento[],
  reservado = 0,
  cartoes: Cartao[] = [],
): ResumoMes {
  const doMes = gastos.filter((g) => mesDoGasto(g, cartoes) === mes);
  // contas pagas com benefício contam como benefício, fora das saídas
  const contasBenef = contas.filter((c) => c.beneficio_id);
  contas = contas.filter((c) => !c.beneficio_id);
  const avista = soma(doMes.filter((g) => g.forma === 'debito'), (g) => g.valor);
  const beneficios = soma(doMes.filter((g) => g.forma === 'beneficio'), (g) => g.valor) + soma(contasBenef, (c) => c.valor);
  const faturas = soma(contas.filter((c) => c.tipo === 'fatura'), (c) => c.valor);
  const contasFixas = soma(contas.filter((c) => c.tipo === 'recorrencia'), (c) => c.valor);
  const entradasFixas = soma(
    recorrencias.filter((r) => r.tipo === 'entrada' && ativaNoMes(r, mes)),
    (r) => pagamentos.find((p) => p.ref_id === r.id && p.mes === mes)?.valor ?? r.valor,
  );
  const entradas = entradasFixas + entradasAvulsas;
  const saidas = avista + faturas + contasFixas + reservado;
  // parcelas no boleto/débito já estão no à vista: só contam no a pagar
  const parcelas = soma(contas.filter((c) => c.tipo === 'parcela'), (c) => c.valor);
  const pago = soma(contas.filter((c) => c.pago), (c) => c.valor);
  return {
    entradas,
    entradasFixas,
    entradasAvulsas,
    saidas,
    avista,
    faturas,
    contasFixas,
    beneficios,
    reservado,
    consumo: soma(doMes, (g) => g.valor),
    saldo: entradas - saidas,
    pago,
    aPagar: contasFixas + faturas + parcelas - pago,
  };
}

export interface FatiaCategoria {
  id: string | null;
  nome: string;
  icone: string;
  cor: string;
  total: number;
  pct: number;
  qtd: number;
}

export function porCategoria(gastos: { categoria_id: string | null; valor: number }[], categorias: Map<string, Categoria>): FatiaCategoria[] {
  const m = new Map<string | null, { total: number; qtd: number }>();
  for (const g of gastos) {
    const k = g.categoria_id && categorias.has(g.categoria_id) ? g.categoria_id : null;
    const a = m.get(k) ?? { total: 0, qtd: 0 };
    a.total += g.valor;
    a.qtd++;
    m.set(k, a);
  }
  // estorno pode zerar ou deixar negativa uma categoria: fica fora do gráfico
  const l = [...m.entries()].filter(([, a]) => a.total > 0);
  const total = soma(l, ([, a]) => a.total);
  return l
    .map(([id, a]) => {
      const c = id ? categorias.get(id) : undefined;
      return {
        id,
        nome: c?.nome ?? 'Sem categoria',
        icone: c?.icone ?? 'help',
        cor: c?.cor ?? '#94a3b8',
        total: a.total,
        qtd: a.qtd,
        pct: pct(a.total, total),
      };
    })
    .sort((a, b) => b.total - a.total);
}

export interface CobrancaBeneficio {
  beneficio_id: string;
  ref_id: string;
  mes: string;
  valor: number;
}

/** Uma cobrança por mês de vencimento de cada conta fixa paga com benefício, até o mês */
export function cobrancasBeneficio(recorrencias: Recorrencia[], valores: { ref_id: string; mes: string; valor: number }[], ate: string) {
  const l: CobrancaBeneficio[] = [];
  for (const r of recorrencias) {
    if (r.tipo !== 'conta' || !r.beneficio_id) continue;
    for (let m = inicioMes(r.inicio); m <= ate; m = addMeses(m, 1))
      if (ativaNoMes(r, m))
        l.push({ beneficio_id: r.beneficio_id, ref_id: r.id, mes: m, valor: valores.find((v) => v.ref_id === r.id && v.mes === m)?.valor ?? r.valor });
  }
  return l;
}

export function saldoBeneficio(b: Beneficio, uso: UsoBeneficio[], mes: string, cobrancas: CobrancaBeneficio[] = []) {
  const usos = uso.filter((u) => u.beneficio_id === b.id);
  const contas = cobrancas.filter((c) => c.beneficio_id === b.id && c.mes >= inicioMes(b.inicio));
  const usadoMes = soma(usos.filter((u) => u.mes === mes), (u) => u.total) + soma(contas.filter((c) => c.mes === mes), (c) => c.valor);
  if (!b.acumula) return { saldo: b.valor_mensal - usadoMes, usadoMes };
  const meses = Math.max(0, mesesEntre(inicioMes(b.inicio), mes) + 1);
  const usado = soma(usos.filter((u) => u.mes <= mes), (u) => u.total) + soma(contas.filter((c) => c.mes <= mes), (c) => c.valor);
  return { saldo: meses * b.valor_mensal - usado, usadoMes };
}

/** Crédito dos benefícios ativos no mês (a partir do início de cada um) */
export const creditoBeneficios = (beneficios: Beneficio[], mes: string) =>
  soma(beneficios.filter((b) => b.ativo && inicioMes(b.inicio) <= mes), (b) => b.valor_mensal);

export type Nivel = 'ok' | 'alerta' | 'estourado';

export interface StatusOrcamento {
  orcamento: Orcamento;
  nome: string;
  /** forma de pagamento do orçamento ('' = qualquer) */
  pagamento: string;
  icone: string;
  cor: string;
  gasto: number;
  pct: number;
  nivel: Nivel;
  /** parte do limite ainda não gasta que entra nas saídas previstas (reserva, mês atual em diante) */
  reservado: number;
}

/** Gastos que contam no orçamento: categoria e forma; no cartão, os da fatura que entra nas contas do mês */
export function gastosDoOrcamento(o: Orcamento, gastos: Gasto[], mes: string, cartoes: Cartao[]) {
  const daCat = o.categoria_id ? gastos.filter((g) => g.categoria_id === o.categoria_id) : gastos;
  if (o.forma === 'cartao') {
    const c = cartoes.find((x) => x.id === o.cartao_id);
    return c ? daCat.filter((g) => g.cartao_id === c.id && g.fatura_mes === faturaDoMes(mes, c)) : [];
  }
  return daCat.filter((g) => noMes(g.data, mes) && (!o.forma || g.forma === o.forma));
}

export function statusOrcamentos(
  orcamentos: Orcamento[],
  gastos: Gasto[],
  mes: string,
  categorias: Map<string, Categoria>,
  cartoes: Cartao[] = [],
  atual = mes,
): StatusOrcamento[] {
  return orcamentos
    .map((o) => {
      const c = o.categoria_id ? categorias.get(o.categoria_id) : undefined;
      const gasto = soma(gastosDoOrcamento(o, gastos, mes, cartoes), (g) => g.valor);
      const p = o.valor > 0 ? Math.round((gasto / o.valor) * 100) : 0;
      const pagamento = o.forma === 'cartao' ? cartoes.find((x) => x.id === o.cartao_id)?.nome ?? 'Cartão' : o.forma === 'debito' ? 'Pix/Débito' : '';
      return {
        orcamento: o,
        nome: c?.nome ?? 'Geral (todos os gastos)',
        pagamento,
        icone: c?.icone ?? 'bar_chart',
        cor: c?.cor ?? '#0f766e',
        gasto,
        pct: p,
        nivel: (p >= 100 ? 'estourado' : p >= o.alerta_pct ? 'alerta' : 'ok') as Nivel,
        reservado: o.reserva && o.forma && mes >= atual ? Math.max(0, Math.round((o.valor - gasto) * 100) / 100) : 0,
      };
    })
    .sort((a, b) => b.pct - a.pct);
}

/**
 * Reservas no saldo dia a dia: no cartão, no vencimento da fatura (vence no mês seguinte: último dia);
 * no débito, dividida pelos dias que restam do mês.
 */
export function reservasPorDia(mes: string, status: StatusOrcamento[], cartoes: Cartao[], hoje: string) {
  const n = diasNoMes(mes);
  const l: ReservaDia[] = [];
  for (const s of status.filter((x) => x.reservado > 0)) {
    const o = s.orcamento;
    const nome = s.pagamento ? `${s.nome} · ${s.pagamento}` : s.nome;
    const c = o.forma === 'cartao' ? cartoes.find((x) => x.id === o.cartao_id) : undefined;
    if (c) {
      const venc = diaNoMes(faturaDoMes(mes, c), c.vencimento_dia);
      l.push({ dia: noMes(venc, mes) ? Number(venc.slice(8, 10)) : n, valor: s.reservado, orcamento_id: o.id, nome, vence: Number(venc.slice(8, 10)) });
      continue;
    }
    const ini = noMes(hoje, mes) ? Number(hoje.slice(8, 10)) : 1;
    for (let d = ini; d <= n; d++) l.push({ dia: d, valor: s.reservado / (n - ini + 1), orcamento_id: o.id, nome });
  }
  return l;
}

/** Ajuste do orçamento que vale no mês: entre os que cobrem o mês, o que começou por último */
export function ajusteOrcamento(o: Orcamento, valores: OrcamentoValor[], mes: string) {
  let v: OrcamentoValor | undefined;
  for (const x of valores)
    if (x.orcamento_id === o.id && x.mes <= mes && (!x.ate || x.ate >= mes) && (!v || x.mes > v.mes || (x.mes === v.mes && x.criado_em > v.criado_em)))
      v = x;
  return v;
}

/** Orçamentos com o limite do mês; sobra desconsiderada no mês tira a reserva */
export const orcamentosNoMes = (orcamentos: Orcamento[], valores: OrcamentoValor[], mes: string, fechados: OrcamentoFechado[] = []) =>
  orcamentos.map((o) => {
    const f = fechados.find((x) => x.orcamento_id === o.id && x.mes === mes);
    return { ...o, valor: ajusteOrcamento(o, valores, mes)?.valor ?? o.valor, ...(f ? { reserva: false, fechado_id: f.id } : {}) };
  });

/** Valor mensal necessário para bater a meta até o prazo */
export function aporteMensal(meta: number, guardado: number, prazo: string | null, mes: string) {
  if (!prazo || guardado >= meta) return null;
  const meses = Math.max(1, mesesEntre(mes, inicioMes(prazo)) + 1);
  return (meta - guardado) / meses;
}

export const MIN_MEDIA = 3;
export const MAX_MEDIA = 12;

/** Média das últimas 12 contas; null com menos de 3 */
export function mediaContas(valores: { mes: string; valor: number }[]) {
  const ult = [...valores].sort((a, b) => b.mes.localeCompare(a.mes)).slice(0, MAX_MEDIA);
  return ult.length >= MIN_MEDIA ? Math.round((soma(ult, (v) => v.valor) / ult.length) * 100) / 100 : null;
}

/** Média de cada conta variável que já tem contas suficientes */
export function mediasVariaveis(recorrencias: Recorrencia[], valores: { ref_id: string; mes: string; valor: number }[]) {
  const m = new Map<string, number>();
  for (const r of recorrencias.filter((x) => x.variavel)) {
    const media = mediaContas(valores.filter((v) => v.ref_id === r.id));
    if (media != null) m.set(r.id, media);
  }
  return m;
}

export const proximosMeses = (mes: string, n: number) => Array.from({ length: n }, (_, i) => addMeses(mes, i));

/** Primeiro mês e dia de uma fixa criada pelo lançamento: no cartão, a fatura da data e o vencimento do cartão */
export function inicioFixa(data: string, cartao?: Cartao) {
  return cartao
    ? { inicio: mesFatura(data, cartao), dia: cartao.vencimento_dia }
    : { inicio: inicioMes(data), dia: Number(data.slice(8, 10)) };
}

/** Cadeia de reajustes de uma recorrência, da mais antiga à mais nova */
export function historicoReajustes(recorrencias: Recorrencia[], id: string) {
  const porId = new Map(recorrencias.map((r) => [r.id, r]));
  let r = porId.get(id);
  if (!r) return [];
  const vistos = new Set<string>();
  while (r.reajuste_de && porId.has(r.reajuste_de) && !vistos.has(r.id)) {
    vistos.add(r.id);
    r = porId.get(r.reajuste_de)!;
  }
  const l: Recorrencia[] = [];
  for (let x: Recorrencia | undefined = r; x && !l.includes(x); x = recorrencias.find((y) => y.reajuste_de === x!.id)) l.push(x);
  return l;
}

export const ACIMA_MEDIA = 1.3;

/** Contas variáveis cuja última conta (até o mês seguinte) veio 30% ou mais acima da média das anteriores */
export function variaveisAcima(recorrencias: Recorrencia[], valores: { ref_id: string; mes: string; valor: number }[], mes: string) {
  const l: { r: Recorrencia; mes: string; valor: number; media: number; pct: number }[] = [];
  for (const r of recorrencias.filter((x) => x.variavel)) {
    const vs = valores.filter((v) => v.ref_id === r.id && v.mes <= addMeses(mes, 1)).sort((a, b) => b.mes.localeCompare(a.mes));
    const [ult, ...ant] = vs;
    if (!ult || ult.mes < mes) continue;
    const media = mediaContas(ant);
    if (media && ult.valor >= media * ACIMA_MEDIA) l.push({ r, mes: ult.mes, valor: ult.valor, media, pct: Math.round((ult.valor / media - 1) * 100) });
  }
  return l;
}

/** Variação % dos gastos lançados contra o mês anterior; no mês corrente compara até o mesmo dia */
export function variacaoGastos(gastos: { data: string; valor: number }[], mes: string, hoje: string) {
  const corte = inicioMes(hoje) === mes ? Number(hoje.slice(8, 10)) : 31;
  const ate = (m: string) => soma(gastos.filter((g) => noMes(g.data, m) && Number(g.data.slice(8, 10)) <= corte), (g) => g.valor);
  const ant = ate(addMeses(mes, -1));
  return ant > 0 ? Math.round((ate(mes) / ant - 1) * 100) : null;
}

export interface DiaSaldo {
  dia: number;
  data: string;
  entra: number;
  sai: number;
  saldo: number;
}

/**
 * Saldo acumulado dia a dia no mês; o último dia bate com o saldo do resumo.
 * Entradas fixas no dia previsto (ou no recebimento), avulsas e à vista na data, contas no vencimento (paga: no pagamento).
 * Conta que vence ou entrada que cai no mês seguinte fica no último dia.
 */
export function saldoDiario(
  mes: string,
  gastos: Gasto[],
  entradas: { data: string; valor: number }[],
  recorrencias: Recorrencia[],
  contas: ContaMes[],
  pagamentos: Pagamento[],
  reservas: { dia: number; valor: number }[] = [],
): DiaSaldo[] {
  const n = diasNoMes(mes);
  const entra = new Array<number>(n + 1).fill(0);
  const sai = new Array<number>(n + 1).fill(0);
  const dia = (d: string) => Number(d.slice(8, 10));
  for (const r of recorrencias.filter((x) => x.tipo === 'entrada' && ativaNoMes(x, mes))) {
    const p = pagamentos.find((x) => x.ref_id === r.id && x.mes === mes);
    const d = dataEntrada(r, mes);
    entra[p?.pago_em && noMes(p.pago_em, mes) ? dia(p.pago_em) : noMes(d, mes) ? dia(d) : n] += p?.valor ?? r.valor;
  }
  for (const e of entradas) if (noMes(e.data, mes)) entra[dia(e.data)] += e.valor;
  for (const g of gastos) if (g.forma === 'debito' && noMes(g.data, mes)) sai[dia(g.data)] += g.valor;
  for (const r of reservas) sai[r.dia] += r.valor;
  for (const c of contas) {
    if (c.beneficio_id || c.tipo === 'parcela') continue;
    const pg = c.pago?.pago_em;
    sai[pg && noMes(pg, mes) ? dia(pg) : noMes(c.vencimento, mes) ? dia(c.vencimento) : n] += c.valor;
  }
  let saldo = 0;
  return Array.from({ length: n }, (_, i) => {
    const d = i + 1;
    saldo += entra[d] - sai[d];
    return { dia: d, data: diaNoMes(mes, d), entra: entra[d], sai: sai[d], saldo: Math.round(saldo * 100) / 100 };
  });
}

/** Parcelas que pesam no mês: no cartão pela fatura das contas do mês, no débito pela data */
export function parcelasDoMes(mes: string, gastos: Gasto[], cartoes: Cartao[]) {
  const porId = new Map(cartoes.map((c) => [c.id, c]));
  const p = gastos.filter((g) => g.parcelamento_id);
  return {
    cartao: soma(p.filter((g) => {
      const c = g.forma === 'cartao' && g.cartao_id ? porId.get(g.cartao_id) : undefined;
      return !!c && g.fatura_mes === faturaDoMes(mes, c);
    }), (g) => g.valor),
    debito: soma(p.filter((g) => g.forma === 'debito' && noMes(g.data, mes)), (g) => g.valor),
  };
}

/** Parcelas que faltam pagar: do mês atual em diante, sem a fatura (cartão) ou a própria parcela (débito) baixada */
export function parcelasEmAberto<T extends Pick<Gasto, 'id' | 'cartao_id' | 'data' | 'fatura_mes'>>(
  parcelas: T[], baixas: Pick<Pagamento, 'tipo' | 'ref_id' | 'mes'>[], atual: string,
) {
  const faturas = new Set(baixas.filter((p) => p.tipo === 'fatura').map((p) => p.ref_id + p.mes));
  const avulsas = new Set(baixas.filter((p) => p.tipo === 'parcela').map((p) => p.ref_id));
  return parcelas.filter((g) => (g.fatura_mes ?? inicioMes(g.data)) >= atual
    && !(g.fatura_mes ? faturas.has(g.cartao_id + g.fatura_mes) : avulsas.has(g.id)));
}

/** % do mês já passado (só no mês corrente) */
export const ritmoMes = (mes: string, hoje: string) =>
  inicioMes(hoje) === mes ? Math.round((Number(hoje.slice(8, 10)) / diasNoMes(mes)) * 100) : null;

export const ACIMA_CATEGORIA = 1.5;

/**
 * Categorias com gasto no mês 50% ou mais acima da média mensal dos meses anteriores (até 3, mínimo 2 com gasto).
 * Média abaixo de `minimo` fica de fora para não avisar por pouco.
 */
export function categoriasAcima(
  doMes: { categoria_id: string | null; valor: number }[],
  anteriores: { categoria_id: string | null; valor: number; data: string }[],
  categorias: Map<string, Categoria>,
  minimo = 50,
) {
  const meses = new Set(anteriores.map((g) => inicioMes(g.data))).size;
  if (meses < 2) return [];
  const media = new Map(porCategoria(anteriores, categorias).map((c) => [c.id, c.total / meses]));
  return porCategoria(doMes, categorias)
    .map((c) => ({ ...c, media: media.get(c.id) ?? 0 }))
    .filter((c) => c.id && c.media >= minimo && c.total >= c.media * ACIMA_CATEGORIA)
    .map((c) => ({ ...c, acima: Math.round((c.total / c.media - 1) * 100) }));
}

/**
 * Fatura aberta na data: total atual e projeção até o fechamento.
 * Compras avulsas do ciclo seguem o ritmo diário; parcelas e contas fixas entram como estão. Menos de 3 dias de ciclo: sem projeção.
 */
export function faturaProjetada(
  c: Cartao,
  gastos: Pick<Gasto, 'cartao_id' | 'valor' | 'data' | 'fatura_mes' | 'parcelamento_id'>[],
  recorrencias: Recorrencia[],
  hoje: string,
) {
  const mes = mesFatura(hoje, c);
  const fecha = fechamentoFatura(mes, c);
  const abriu = inicioFatura(mes, c);
  const dela = gastos.filter((g) => g.cartao_id === c.id && g.fatura_mes === mes);
  const atual = soma(dela, (g) => g.valor) + soma(fixasNaFatura(mes, c, recorrencias), (f) => f.valor);
  const avulsas = soma(dela.filter((g) => !g.parcelamento_id && g.data >= abriu && g.data <= hoje), (g) => g.valor);
  const passados = diffDias(abriu, hoje) + 1;
  const resto = diffDias(abriu, fecha) - passados;
  const projetada = passados >= 3 ? atual + (avulsas / passados) * Math.max(resto, 0) : atual;
  return { mes, fecha, atual, projetada: Math.round(projetada * 100) / 100 };
}

/**
 * Fatura aberta dia a dia: `real` acumula as compras avulsas sobre parcelas e fixas até hoje;
 * `prevista` segue de hoje até a véspera do fechamento no ritmo diário (mesma conta de faturaProjetada).
 */
export function curvaFatura(
  c: Cartao,
  gastos: Pick<Gasto, 'cartao_id' | 'valor' | 'data' | 'fatura_mes' | 'parcelamento_id'>[],
  recorrencias: Recorrencia[],
  hoje: string,
) {
  const p = faturaProjetada(c, gastos, recorrencias, hoje);
  const abriu = inicioFatura(p.mes, c);
  const dela = gastos.filter((g) => g.cartao_id === c.id && g.fatura_mes === p.mes);
  const avulsa = (g: (typeof dela)[number]) => !g.parcelamento_id && g.data >= abriu && g.data <= hoje;
  const base = p.atual - soma(dela.filter(avulsa), (g) => g.valor);
  const n = diffDias(abriu, p.fecha);
  const iHoje = diffDias(abriu, hoje);
  const ritmo = iHoje >= 2 && n - 1 > iHoje ? (p.projetada - p.atual) / (n - 1 - iHoje) : 0;
  const dias: string[] = [];
  const real: (number | null)[] = [];
  const prevista: (number | null)[] = [];
  let acc = base;
  for (let i = 0; i < n; i++) {
    const d = addDias(abriu, i);
    dias.push(d);
    if (i <= iHoje) {
      acc += soma(dela.filter((g) => avulsa(g) && g.data === d), (g) => g.valor);
      real.push(Math.round(acc * 100) / 100);
    } else real.push(null);
    prevista.push(i >= iHoje && ritmo > 0 ? Math.round((p.atual + ritmo * (i - iHoje)) * 100) / 100 : null);
  }
  return { ...p, dias, real, prevista, hoje: iHoje };
}

const PASSO: Record<Frequencia, (d: string, i: number) => string> = {
  semana: (d, i) => addDias(d, 7 * i),
  quinzena: (d, i) => addDias(d, 15 * i),
  mes: (d, i) => addMeses(d, i),
};

/**
 * Depósitos de `valor` a cada período, o primeiro em `de`: quantos e em que data cobrem o que falta;
 * com prazo, quanto junta até ele e quantos dias antes (negativo: depois) a meta chega.
 */
export function simularDepositos(falta: number, valor: number, freq: Frequencia, de: string, prazo: string | null) {
  if (valor <= 0 || falta <= 0) return null;
  const depositos = Math.ceil(falta / valor - 1e-9);
  const data = PASSO[freq](de, depositos - 1);
  let noPrazo = 0;
  if (prazo) while (noPrazo < depositos && PASSO[freq](de, noPrazo) <= prazo) noPrazo++;
  return {
    depositos,
    data,
    total: depositos * valor,
    ...(prazo ? { ateOPrazo: Math.min(noPrazo * valor, falta), folga: diffDias(data, prazo) } : {}),
  };
}

/** Quanto depositar por período para cobrir o que falta até o prazo (primeiro depósito em `de`) */
export function depositoNecessario(falta: number, freq: Frequencia, de: string, prazo: string) {
  if (falta <= 0 || prazo < de) return null;
  let n = 0;
  while (PASSO[freq](de, n) <= prazo) n++;
  return Math.ceil((falta / n) * 100) / 100;
}

export type GastoHist = Pick<Gasto, 'descricao' | 'valor' | 'data' | 'categoria_id' | 'forma' | 'cartao_id' | 'fatura_mes' | 'parcelamento_id'>;

export interface CompraRecorrente {
  chave: string;
  descricao: string;
  valor: number;
  dia: number;
  categoria_id: string | null;
  cartao_id: string | null;
  /** primeiro mês da conta fixa: o seguinte ao último lançamento (fatura, no cartão) */
  inicio: string;
}

/**
 * Gasto avulso lançado uma vez por mês nos 3 meses antes de `mes`, com valor parecido (até 25% de diferença)
 * e sem conta fixa de mesmo nome: candidato a virar conta fixa.
 */
export function comprasRecorrentes(gastos: GastoHist[], recorrencias: Recorrencia[], mes: string): CompraRecorrente[] {
  const fixas = new Set(recorrencias.filter((r) => r.tipo === 'conta').map((r) => normalizar(r.descricao)));
  const meses = [-3, -2, -1].map((n) => addMeses(mes, n));
  const grupos = new Map<string, GastoHist[]>();
  for (const g of gastos) {
    if (g.parcelamento_id || g.forma === 'beneficio') continue;
    const k = normalizar(g.descricao);
    if (k && !fixas.has(k)) grupos.set(k, [...(grupos.get(k) ?? []), g]);
  }
  const l: CompraRecorrente[] = [];
  for (const [chave, gs] of grupos) {
    if (!meses.every((m) => gs.filter((g) => noMes(g.data, m)).length === 1)) continue;
    const valores = gs.map((g) => g.valor);
    if (Math.max(...valores) > Math.min(...valores) * 1.25) continue;
    const ult = gs.reduce((a, b) => (b.data > a.data ? b : a));
    const base = ult.forma === 'cartao' && ult.fatura_mes ? ult.fatura_mes : inicioMes(ult.data);
    l.push({
      chave, descricao: ult.descricao, valor: ult.valor, dia: Number(ult.data.slice(8, 10)), categoria_id: ult.categoria_id,
      cartao_id: ult.forma === 'cartao' ? ult.cartao_id : null, inicio: addMeses(base, 1),
    });
  }
  return l.sort((a, b) => b.valor - a.valor);
}

export interface Transferencia {
  de: string;
  para: string;
  valor: number;
}

/**
 * Acerto do mês entre os membros: gastos divididos com data no mês (sem benefício) rateados por igual,
 * ou pelo `pesos` (% de cada membro) quando todos têm peso e a soma é positiva.
 * Saldo positivo = tem a receber. Acertos já feitos no mês entram no saldo; transferências quitam do maior devedor ao maior credor.
 */
export function acertoMes(
  gastos: Pick<Gasto, 'valor' | 'data' | 'forma' | 'criado_por' | 'pago_por' | 'dividido'>[],
  membros: string[],
  acertos: { mes: string; de: string | null; para: string | null; valor: number }[],
  mes: string,
  pesos?: Map<string, number | null | undefined>,
) {
  const div = gastos.filter((g) => g.dividido !== false && g.forma !== 'beneficio' && noMes(g.data, mes));
  const total = soma(div, (g) => g.valor);
  const parte = membros.length ? total / membros.length : 0;
  const somaPesos = membros.reduce((a, m) => a + (pesos?.get(m) ?? NaN), 0);
  const proporcional = somaPesos > 0;
  const parteDe = (m: string) => (proporcional ? (total * pesos!.get(m)!) / somaPesos : parte);
  const saldo = new Map(membros.map((m) => [m, -parteDe(m)]));
  const somar = (id: string, v: number) => saldo.has(id) && saldo.set(id, saldo.get(id)! + v);
  for (const g of div) somar(g.pago_por ?? g.criado_por ?? '', g.valor);
  for (const a of acertos.filter((a) => a.mes === mes)) {
    somar(a.de ?? '', a.valor);
    somar(a.para ?? '', -a.valor);
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  const deve = [...saldo].filter(([, v]) => v < -0.004).map(([id, v]) => ({ id, v: -v })).sort((a, b) => b.v - a.v);
  const recebe = [...saldo].filter(([, v]) => v > 0.004).map(([id, v]) => ({ id, v })).sort((a, b) => b.v - a.v);
  const transferencias: Transferencia[] = [];
  for (const d of deve)
    for (const c of recebe) {
      const v = Math.min(d.v, c.v);
      if (v < 0.005) continue;
      transferencias.push({ de: d.id, para: c.id, valor: r2(v) });
      d.v -= v;
      c.v -= v;
    }
  const partes = proporcional ? membros.map((id) => ({ id, valor: r2(parteDe(id)), pct: Math.round((pesos!.get(id)! / somaPesos) * 100) })) : null;
  return { total: r2(total), parte: r2(parte), partes, saldos: new Map([...saldo].map(([k, v]) => [k, r2(v)])), transferencias };
}

/** Alíquota do IR na renda fixa pelo prazo em meses (tabela regressiva) */
export const aliquotaIR = (meses: number) => (meses <= 6 ? 0.225 : meses <= 12 ? 0.2 : meses <= 24 ? 0.175 : 0.15);

/** Taxa mensal líquida de IR de uma aplicação a `pctCdi`% de um CDI anual (em %), pelo prazo em meses */
export function taxaMensal(cdiAno: number, pctCdi: number, meses: number, comIR = true) {
  const bruta = Math.pow(1 + (cdiAno / 100) * (pctCdi / 100), 1 / 12) - 1;
  return comIR ? bruta * (1 - aliquotaIR(meses)) : bruta;
}

/**
 * À vista x parcelado: o dinheiro do à vista fica aplicado a `taxa` ao mês e paga uma parcela por mês
 * (a primeira daqui a 1 mês, ou hoje com `entrada`). `custoHoje` é quanto precisa ter aplicado hoje
 * para pagar todas; `sobra` é o que resta aplicado no fim; `juros` é a taxa mensal embutida no parcelado.
 */
export function avistaOuParcelado(avista: number, parcela: number, n: number, taxa: number, entrada = false) {
  if (avista <= 0 || parcela <= 0 || n < 1) return null;
  const desc = (i: number) => Array.from({ length: n }, (_, k) => parcela / Math.pow(1 + i, k + (entrada ? 0 : 1))).reduce((a, b) => a + b, 0);
  const custoHoje = desc(taxa);
  let saldo = avista;
  const meses: { mes: number; saldo: number }[] = [];
  for (let k = entrada ? 0 : 1; k <= n - (entrada ? 1 : 0); k++) {
    if (k > 0) saldo *= 1 + taxa;
    saldo -= parcela;
    meses.push({ mes: k, saldo: Math.round(saldo * 100) / 100 });
  }
  // juros embutidos: taxa que iguala o valor presente das parcelas ao preço à vista
  let juros: number | null = null;
  if (parcela * n > avista) {
    let lo = 0;
    let hi = 1;
    for (let i = 0; i < 60; i++) {
      const m = (lo + hi) / 2;
      if (desc(m) > avista) lo = m;
      else hi = m;
    }
    juros = (lo + hi) / 2;
  }
  const r2 = (v: number) => Math.round(v * 100) / 100;
  return { total: r2(parcela * n), custoHoje: r2(custoHoje), economia: r2(avista - custoHoje), sobra: r2(saldo), meses, juros, compensa: custoHoje < avista ? ('parcelado' as const) : ('avista' as const) };
}

const r2 = (v: number) => Math.round(v * 100) / 100;

/** Parcela fixa (tabela Price) de `pv` a `i` ao mês em `n` meses */
export const parcelaPrice = (pv: number, i: number, n: number) => (i > 0 ? (pv * i) / (1 - Math.pow(1 + i, -n)) : pv / n);

/**
 * Empréstimo de `valor` em `n` parcelas fixas a `taxa` ao mês. Com `iof`, financia junto o IOF de pessoa física
 * (0,38% + 0,0082% ao dia sobre cada amortização, até 365 dias). `custo` = tudo que paga além do valor.
 */
export function emprestimo(valor: number, taxa: number, n: number, iof = false) {
  if (valor <= 0 || n < 1) return null;
  const imposto = (pv: number) => {
    const p = parcelaPrice(pv, taxa, n);
    let saldo = pv;
    let t = pv * 0.0038;
    for (let k = 1; k <= n; k++) {
      const amort = p - saldo * taxa;
      saldo -= amort;
      t += amort * 0.000082 * Math.min(k * 30, 365);
    }
    return t;
  };
  let pv = valor;
  if (iof) for (let k = 0; k < 4; k++) pv = valor + imposto(pv);
  const parcela = r2(parcelaPrice(pv, taxa, n));
  return { parcela, total: r2(parcela * n), custo: r2(parcela * n - valor), iof: r2(pv - valor) };
}

/**
 * Dívida que rola a `taxa` ao mês pagando `pagamento` por mês. `teto` limita a soma dos juros
 * (rotativo do cartão: no máximo 100% da dívida, Lei 14.690/2023). `meses` null = o pagamento não cobre os juros.
 */
export function quitarDivida(divida: number, taxa: number, pagamento: number, teto = Infinity) {
  if (divida <= 0 || pagamento <= 0) return null;
  const jurosMes = r2(divida * taxa);
  if (teto === Infinity && pagamento <= divida * taxa) return { meses: null, juros: 0, total: 0, jurosMes, tabela: [] };
  let saldo = divida;
  let juros = 0;
  const tabela: { mes: number; juros: number; pago: number; saldo: number }[] = [];
  for (let k = 1; saldo > 0.005 && k <= 600; k++) {
    const j = Math.min(saldo * taxa, Math.max(teto - juros, 0));
    juros += j;
    saldo += j;
    const pago = Math.min(pagamento, saldo);
    saldo -= pago;
    tabela.push({ mes: k, juros: r2(j), pago: r2(pago), saldo: r2(saldo) });
  }
  return { meses: saldo <= 0.005 ? tabela.length : null, juros: r2(juros), total: r2(divida + juros), jurosMes, tabela };
}

/** INSS 2026 (progressivo por faixa, teto R$ 8.475,55) */
const INSS: [number, number][] = [[1621, 0.075], [2902.84, 0.09], [4354.27, 0.12], [8475.55, 0.14]];
/** IR mensal: limite da faixa, alíquota e parcela a deduzir */
const IR: [number, number, number][] = [[2428.8, 0, 0], [2826.65, 0.075, 182.16], [3751.05, 0.15, 394.16], [4664.68, 0.225, 675.49], [Infinity, 0.275, 908.73]];

export function inss(bruto: number) {
  let t = 0;
  let ant = 0;
  for (const [lim, a] of INSS) {
    if (bruto <= ant) break;
    t += (Math.min(bruto, lim) - ant) * a;
    ant = lim;
  }
  return r2(t);
}

/**
 * IR na fonte de 2026: usa o desconto simplificado (R$ 607,20) quando ele é maior que INSS + dependentes,
 * e aplica a redução da Lei 15.270/2025 (zera até R$ 5.000 de rendimento e diminui até R$ 7.350).
 */
export function irFonte(bruto: number, inssPago: number, dependentes = 0, simplificado = true) {
  const deducoes = inssPago + dependentes * 189.59;
  const base = bruto - (simplificado ? Math.max(deducoes, 607.2) : deducoes);
  const [, a, d] = IR.find(([lim]) => base <= lim)!;
  const ir = Math.max(base * a - d, 0);
  const reducao = bruto <= 5000 ? ir : bruto <= 7350 ? 978.62 - 0.133145 * bruto : 0;
  return r2(Math.max(ir - reducao, 0));
}

export function salarioLiquido(bruto: number, dependentes = 0, outros = 0) {
  if (bruto <= 0) return null;
  const i = inss(bruto);
  const ir = irFonte(bruto, i, dependentes);
  return { inss: i, ir, outros: r2(outros), liquido: r2(bruto - i - ir - outros), fgts: r2(bruto * 0.08) };
}

/**
 * 13º salário: (bruto + média de adicionais) × meses trabalhados / 12.
 * Em duas parcelas, a 1ª (até 30/11) é metade sem desconto e a 2ª (até 20/12) leva todo o INSS e o IR.
 * IR do 13º é tributação exclusiva: deduz INSS e dependentes, sem o desconto simplificado.
 */
export function decimoTerceiro(bruto: number, meses = 12, dependentes = 0, adicionais = 0) {
  if (bruto <= 0 || meses < 1) return null;
  const total = r2(((bruto + adicionais) * Math.min(meses, 12)) / 12);
  const i = inss(total);
  const ir = irFonte(total, i, dependentes, false);
  const primeira = r2(total / 2);
  const liquido = r2(total - i - ir);
  return { total, inss: i, ir, liquido, primeira, segunda: r2(liquido - primeira) };
}

/**
 * `inicial` hoje e `aporte` no começo de cada mês, por `n` meses a `taxa` bruta ao mês.
 * Com `ir`, cada depósito paga no resgate o IR pelo tempo que ficou aplicado (tabela regressiva).
 */
export function rendimento(inicial: number, aporte: number, n: number, taxa: number, ir = true) {
  if (n < 1 || (inicial <= 0 && aporte <= 0)) return null;
  let bruto = 0;
  let imposto = 0;
  for (let k = 0; k < n; k++) {
    const v = aporte + (k === 0 ? inicial : 0);
    const ganho = v * (Math.pow(1 + taxa, n - k) - 1);
    bruto += v + ganho;
    if (ir) imposto += ganho * aliquotaIR(n - k);
  }
  const depositado = inicial + aporte * n;
  return { depositado: r2(depositado), final: r2(bruto - imposto), imposto: r2(imposto), ganho: r2(bruto - imposto - depositado) };
}

type GastoDup = Pick<Gasto, 'id' | 'descricao' | 'valor' | 'data' | 'parcelamento_id' | 'nao_duplicado'>;

/**
 * Pares de gastos com mesmo valor, mesma descrição e até 1 dia de diferença.
 * Par em que os dois foram confirmados (nao_duplicado) não volta; parcelas do mesmo parcelamento não contam.
 */
export function duplicados<T extends GastoDup>(gastos: T[]): [T, T][] {
  const grupos = new Map<string, T[]>();
  for (const g of gastos) {
    const k = `${g.valor.toFixed(2)}|${normalizar(g.descricao)}`;
    grupos.set(k, [...(grupos.get(k) ?? []), g]);
  }
  const pares: [T, T][] = [];
  for (const l of grupos.values()) {
    if (l.length < 2) continue;
    l.sort((a, b) => a.data.localeCompare(b.data));
    for (let i = 0; i < l.length; i++)
      for (let j = i + 1; j < l.length && diffDias(l[i].data, l[j].data) <= 1; j++) {
        const [a, b] = [l[i], l[j]];
        if ((a.nao_duplicado && b.nao_duplicado) || (a.parcelamento_id && a.parcelamento_id === b.parcelamento_id)) continue;
        pares.push([a, b]);
      }
  }
  return pares;
}

/** Valor da conta fixa no mês: o pago/informado ou o cadastrado */
const valorFixa = (r: Recorrencia, mes: string, pagamentos: Pagamento[]) =>
  pagamentos.find((p) => p.tipo === 'recorrencia' && p.ref_id === r.id && p.mes === mes)?.valor ?? r.valor;

/** Custo dos meses por categoria: gastos pela data + contas fixas ativas */
export function custoPorCategoria(meses: string[], gastos: Pick<Gasto, 'data' | 'valor' | 'categoria_id'>[], recorrencias: Recorrencia[], pagamentos: Pagamento[]) {
  const m = new Map<string | null, number>();
  const somar = (cat: string | null, v: number) => m.set(cat, (m.get(cat) ?? 0) + v);
  for (const g of gastos) if (meses.some((x) => noMes(g.data, x))) somar(g.categoria_id, g.valor);
  for (const mes of meses)
    for (const r of recorrencias) if (r.tipo === 'conta' && ativaNoMes(r, mes)) somar(r.categoria_id, valorFixa(r, mes, pagamentos));
  return m;
}

export interface Variacao {
  id: string | null;
  /** média mensal no período anterior e no atual */
  antes: number;
  agora: number;
  /** null: não existia antes */
  pct: number | null;
}

const variacao = (antes: number, agora: number) => (antes > 0 ? Math.round((agora / antes - 1) * 1000) / 10 : null);

/** Custo de vida do casal: média mensal de `atual` contra `anterior`, no total e por categoria (maior mudança primeiro) */
export function inflacaoCasal(atual: string[], anterior: string[], gastos: Pick<Gasto, 'data' | 'valor' | 'categoria_id'>[], recorrencias: Recorrencia[], pagamentos: Pagamento[]) {
  const a = custoPorCategoria(atual, gastos, recorrencias, pagamentos);
  const b = custoPorCategoria(anterior, gastos, recorrencias, pagamentos);
  const media = (m: Map<string | null, number>, n: number) => soma([...m.values()], (v) => v) / n;
  const antes = media(b, anterior.length);
  const agora = media(a, atual.length);
  const cats: Variacao[] = [...new Set([...a.keys(), ...b.keys()])]
    .map((id) => {
      const x = (b.get(id) ?? 0) / anterior.length;
      const y = (a.get(id) ?? 0) / atual.length;
      return { id, antes: x, agora: y, pct: variacao(x, y) };
    })
    .filter((c) => Math.abs(c.agora) >= 0.01 || Math.abs(c.antes) >= 0.01)
    .sort((p, q) => Math.abs(q.agora - q.antes) - Math.abs(p.agora - p.antes));
  return { antes, agora, pct: variacao(antes, agora), cats };
}

export interface Deducao {
  data: string;
  descricao: string;
  categoria_id: string | null;
  valor: number;
  /** quem pagou (gasto) ou null (conta fixa) */
  pessoa: string | null;
  gasto: Gasto | null;
}

/**
 * Despesas dedutíveis do ano (categorias marcadas): gastos pela data e contas fixas pagas no ano.
 * Fixa no cartão não tem baixa própria: conta todo mês ativo até `ate` com o valor cadastrado.
 */
export function deducoesIR(ano: number, gastos: Gasto[], recorrencias: Recorrencia[], pagamentos: Pagamento[], dedutiveis: Set<string>, ate: string): Deducao[] {
  const ded = (c: string | null) => !!c && dedutiveis.has(c);
  const l: Deducao[] = gastos
    .filter((g) => g.data.startsWith(`${ano}-`) && ded(g.categoria_id))
    .map((g) => ({ data: g.data, descricao: g.descricao, categoria_id: g.categoria_id, valor: g.valor, pessoa: g.pago_por ?? g.criado_por, gasto: g }));
  for (const r of recorrencias.filter((x) => x.tipo === 'conta' && ded(x.categoria_id)))
    for (let i = 1; i <= 12; i++) {
      const mes = `${ano}-${String(i).padStart(2, '0')}-01`;
      if (mes > ate || !ativaNoMes(r, mes)) continue;
      const p = pagamentos.find((x) => x.tipo === 'recorrencia' && x.ref_id === r.id && x.mes === mes);
      if (p?.pago_em) l.push({ data: p.pago_em, descricao: r.descricao, categoria_id: r.categoria_id, valor: p.valor, pessoa: null, gasto: null });
      else if (r.cartao_id) l.push({ data: diaNoMes(mes, r.dia), descricao: r.descricao, categoria_id: r.categoria_id, valor: p?.valor ?? r.valor, pessoa: null, gasto: null });
    }
  return l.sort((a, b) => a.data.localeCompare(b.data));
}

export interface PrecoItem {
  chave: string;
  nome: string;
  vezes: number;
  /** média das primeiras e das últimas compras (até 3 de cada lado) */
  antes: number;
  agora: number;
  pct: number;
  ultima: string;
}

/**
 * Compras avulsas que se repetem com a mesma descrição (gasolina, padaria...): quanto o valor mudou.
 * Precisa de `minimo` compras espalhadas por 2 meses ou mais; maior alta primeiro.
 */
export function precosRepetidos(gastos: Pick<Gasto, 'descricao' | 'valor' | 'data' | 'parcelamento_id'>[], minimo = 4): PrecoItem[] {
  const grupos = new Map<string, Pick<Gasto, 'descricao' | 'valor' | 'data'>[]>();
  for (const g of gastos) {
    if (g.parcelamento_id || g.valor <= 0) continue;
    const k = normalizar(g.descricao).replace(/\s+/g, ' ');
    if (k) grupos.set(k, [...(grupos.get(k) ?? []), g]);
  }
  const media = (l: { valor: number }[]) => soma(l, (x) => x.valor) / l.length;
  const l: PrecoItem[] = [];
  for (const [chave, gs] of grupos) {
    if (gs.length < minimo) continue;
    gs.sort((a, b) => a.data.localeCompare(b.data));
    const ultima = gs[gs.length - 1];
    if (diffDias(gs[0].data, ultima.data) < 60) continue;
    const k = Math.min(3, Math.floor(gs.length / 2));
    const antes = media(gs.slice(0, k));
    const agora = media(gs.slice(-k));
    l.push({ chave, nome: ultima.descricao, vezes: gs.length, antes, agora, pct: Math.round((agora / antes - 1) * 1000) / 10, ultima: ultima.data });
  }
  return l.sort((a, b) => b.pct - a.pct);
}

/** Tempo de trabalho que um valor custa; jornada mensal como na CLT (44 h/semana = 220 h). null sem ganho informado */
export function tempoDeTrabalho(valor: number, ganhoMensal: number, horasSemana = 44) {
  if (valor <= 0 || ganhoMensal <= 0 || horasSemana <= 0) return null;
  const horas = valor / (ganhoMensal / (horasSemana * 5));
  const h = Math.floor(horas);
  const min = Math.round((horas - h) * 60);
  const dias = horas / (horasSemana / 5);
  const texto = dias >= 1 ? `${dias.toLocaleString('pt-BR', { maximumFractionDigits: 1 })} ${dias < 2 ? 'dia' : 'dias'} de trabalho` : h ? `${h} h${min ? ` ${min} min` : ''} de trabalho` : `${Math.max(min, 1)} min de trabalho`;
  return { horas, dias, texto };
}

export interface Aumento {
  chave: string;
  descricao: string;
  antes: number;
  agora: number;
  pct: number;
  data: string;
}

/**
 * Cobrança que se repete (mesma descrição em 3 meses ou mais, sem parcela) e cujo último valor subiu ≥ 3% e ≥ R$ 1
 * sobre os anteriores, que estavam estáveis (até 10% de diferença). Pega aumento de assinatura lançada à mão ou importada.
 */
export function aumentosRecorrentes(gastos: GastoHist[], mes: string): Aumento[] {
  const grupos = new Map<string, GastoHist[]>();
  for (const g of gastos) {
    if (g.parcelamento_id || g.valor <= 0 || g.forma === 'beneficio') continue;
    const k = normalizar(g.descricao);
    if (k) grupos.set(k, [...(grupos.get(k) ?? []), g]);
  }
  const l: Aumento[] = [];
  for (const [chave, gs] of grupos) {
    const porMes = new Map<string, GastoHist>();
    for (const g of [...gs].sort((a, b) => a.data.localeCompare(b.data))) porMes.set(inicioMes(g.data), g);
    const ult = porMes.get(mes);
    const ant = [...porMes.entries()].filter(([m]) => m < mes).map(([, g]) => g.valor);
    if (!ult || ant.length < 2 || gs.filter((g) => noMes(g.data, mes)).length > 1) continue;
    const min = Math.min(...ant);
    const max = Math.max(...ant);
    if (max > min * 1.1) continue;
    const antes = ant.at(-1)!;
    if (ult.valor >= antes * 1.03 && ult.valor - antes >= 1)
      l.push({ chave, descricao: ult.descricao, antes, agora: ult.valor, pct: Math.round((ult.valor / antes - 1) * 100), data: ult.data });
  }
  return l.sort((a, b) => b.agora - b.antes - (a.agora - a.antes));
}

/** Contas fixas reajustadas para cima com início no mês (assinatura que subiu de preço) */
export function reajustesNoMes(recorrencias: Recorrencia[], mes: string) {
  const porId = new Map(recorrencias.map((r) => [r.id, r]));
  return recorrencias
    .filter((r) => r.tipo === 'conta' && r.reajuste_de && inicioMes(r.inicio) === mes)
    .map((r) => ({ r, antes: porId.get(r.reajuste_de!)?.valor ?? 0 }))
    .filter((x) => x.antes > 0 && x.r.valor > x.antes)
    .map((x) => ({ ...x, pct: Math.round((x.r.valor / x.antes - 1) * 100) }));
}

/** dia a dia: débito ou cartão, fora de parcelamento e de cofrinho, sem estorno */
const ehDiaADia = (g: Pick<Gasto, 'forma' | 'parcelamento_id' | 'cofrinho_id' | 'valor'>) =>
  (g.forma === 'debito' || g.forma === 'cartao') && !g.parcelamento_id && !g.cofrinho_id && g.valor > 0;

export interface PrevisaoMes {
  /** saldo previsto no último dia, no ritmo atual */
  sobra: number;
  /** dia a dia que ainda deve pesar no mês (já sem a reserva de orçamento) */
  aSair: number;
  /** média por dia do dia a dia lançado até hoje */
  ritmo: number;
  /** dias que faltam depois de hoje */
  resta: number;
  /** quanto dá para gastar por dia até o fim e ainda fechar no alvo (meta de sobra ou zero) */
  porDia: number;
  alvo: number;
}

/**
 * Saldo no fim do mês corrente se o dia a dia seguir no ritmo de agora.
 * Débito: média diária × dias restantes. Cartão: projeção da fatura aberta (faturaProjetada), só se ela vence neste mês.
 * A reserva de orçamento já está no saldo e cobre parte do que vai sair. Antes do 3º dia ou fora do mês corrente: null.
 */
export function previsaoFimMes(
  mes: string, hoje: string, saldo: number, reservado: number, gastos: Gasto[], cartoes: Cartao[], recorrencias: Recorrencia[], alvo = 0,
): PrevisaoMes | null {
  if (inicioMes(hoje) !== mes) return null;
  const dia = Number(hoje.slice(8, 10));
  if (dia < 3) return null;
  const resta = diasNoMes(mes) - dia;
  const doMes = gastos.filter((g) => ehDiaADia(g) && noMes(g.data, mes) && g.data <= hoje);
  const debito = soma(doMes.filter((g) => g.forma === 'debito'), (g) => g.valor) / dia;
  let cartao = 0;
  for (const c of cartoes.filter((x) => x.ativo)) {
    const p = faturaProjetada(c, gastos, recorrencias, hoje);
    if (faturaDoMes(mes, c) === p.mes) cartao += Math.max(0, p.projetada - p.atual);
  }
  const aSair = Math.max(0, debito * resta + cartao - reservado);
  return {
    sobra: r2(saldo - aSair),
    aSair: r2(aSair),
    ritmo: r2(soma(doMes, (g) => g.valor) / dia),
    resta,
    porDia: resta > 0 ? r2(Math.max(0, (saldo + reservado - alvo) / resta)) : 0,
    alvo,
  };
}

export const INCOMUM = 2;

/**
 * Gastos dos últimos 10 dias bem acima do costume para a mesma descrição (3+ vezes nos meses anteriores):
 * o dobro da média e ao menos R$ 30 a mais. Mais recentes primeiro, até 3.
 */
export function gastosIncomuns<T extends Pick<Gasto, 'descricao' | 'valor' | 'data' | 'parcelamento_id'>>(
  doMes: T[], anteriores: Pick<Gasto, 'descricao' | 'valor' | 'parcelamento_id'>[], hoje: string,
) {
  const hist = new Map<string, number[]>();
  for (const g of anteriores) {
    if (g.parcelamento_id || g.valor <= 0) continue;
    const k = normalizar(g.descricao);
    hist.set(k, [...(hist.get(k) ?? []), g.valor]);
  }
  const desde = addDias(hoje, -10);
  return doMes
    .filter((g) => !g.parcelamento_id && g.valor > 0 && g.data >= desde && g.data <= hoje)
    .map((g) => {
      const h = hist.get(normalizar(g.descricao));
      const media = h && h.length >= 3 ? soma(h, (v) => v) / h.length : 0;
      return media && g.valor >= media * INCOMUM && g.valor - media >= 30 ? { g, media: r2(media), vezes: r2(g.valor / media) } : null;
    })
    .filter((x) => !!x)
    .sort((a, b) => b.g.data.localeCompare(a.g.data))
    .slice(0, 3);
}

/**
 * Categorias que ainda não passaram do normal, mas no ritmo do mês vão passar: projeção ≥ 1,5× a média,
 * já com 80% da média gasta. Só do 8º dia até 3 dias antes do fim; média abaixo de `minimo` fica de fora.
 */
export function categoriasNoRitmo(
  doMes: { categoria_id: string | null; valor: number }[],
  anteriores: { categoria_id: string | null; valor: number; data: string }[],
  categorias: Map<string, Categoria>,
  mes: string,
  hoje: string,
  minimo = 100,
) {
  if (inicioMes(hoje) !== mes) return [];
  const dia = Number(hoje.slice(8, 10));
  const dias = diasNoMes(mes);
  if (dia < 8 || dia > dias - 3) return [];
  const meses = new Set(anteriores.map((g) => inicioMes(g.data))).size;
  if (meses < 2) return [];
  const media = new Map(porCategoria(anteriores, categorias).map((c) => [c.id, c.total / meses]));
  return porCategoria(doMes, categorias)
    .map((c) => ({ ...c, media: r2(media.get(c.id) ?? 0), projetado: r2((c.total / dia) * dias) }))
    .filter((c) => c.id && c.media >= minimo && c.total < c.media * ACIMA_CATEGORIA && c.total >= c.media * 0.8 && c.projetado >= c.media * ACIMA_CATEGORIA);
}
