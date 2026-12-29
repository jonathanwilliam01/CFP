import { Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { Preferencias } from './preferencias';
import { addDias, diasNoMes, diffDias, fechamentoFatura, hoje, inicioFatura, mesAtual, mesFatura, nomeMes } from './datas';
import { aporteMensal, ativaNoMes, dataEntrada, categoriasAcima, categoriasNoRitmo, gastosIncomuns, duplicados, faturaProjetada, fixasNaFatura, porCategoria, reajustesNoMes, saldoBeneficio, variaveisAcima } from './financas';
import { moeda, pct, soma, variacao } from './formato';
import { Chat } from './chat';
import { Push } from './push';
import { Store } from './store';

export type NivelAviso = 'perigo' | 'alerta' | 'info' | 'sucesso';

export interface Aviso {
  id: string;
  nivel: NivelAviso;
  icone: string;
  titulo: string;
  texto: string;
  link?: string;
}

export interface Dica {
  icone: string;
  titulo: string;
  texto: string;
}

const GERAIS: Dica[] = [
  { icone: 'health_and_safety', titulo: 'Reserva de emergência', texto: 'Tente guardar o equivalente a 6 meses de gastos fixos num cofrinho só para imprevistos.' },
  { icone: 'pie_chart', titulo: 'Regra 50/30/20', texto: '50% para necessidades, 30% para desejos e 20% para guardar ou investir.' },
  { icone: 'event_available', titulo: 'Melhor dia de compra', texto: 'Comprar logo após o fechamento do cartão dá quase 40 dias até pagar.' },
  { icone: 'autorenew', titulo: 'Revise assinaturas', texto: 'Uma vez por trimestre, cancele serviços que vocês não usaram no último mês.' },
  { icone: 'shopping_cart', titulo: 'Lista no mercado', texto: 'Ir ao mercado com lista e sem fome reduz bastante as compras por impulso.' },
  { icone: 'hourglass_top', titulo: 'Regra das 48h', texto: 'Para compras não essenciais, espere 48h antes de decidir. Muita vontade passa.' },
];

@Injectable({ providedIn: 'root' })
export class Insights {
  private push = inject(Push);
  private s = inject(Store);
  private chat = inject(Chat);
  private prefs = inject(Preferencias);
  private lidas = signal<string[]>(JSON.parse(localStorage.getItem('cfp.lidas') ?? '[]'));
  /** avisos tirados do Início */
  readonly dispensados = signal<string[]>(JSON.parse(localStorage.getItem('cfp.dispensados') ?? '[]'));

  /** Mensagens não lidas no chat (vale em qualquer mês) */
  private avisoChat = computed<Aviso[]>(() => {
    const m = this.chat.ultimaNaoLida();
    if (!m) return [];
    const n = this.chat.naoLidas();
    const nome = this.s.nomeAutor(m.user_id) || 'Chat';
    const texto = m.texto.length > 80 ? m.texto.slice(0, 80) + '…' : m.texto;
    return [{ id: `chat-${m.id}`, nivel: 'info', icone: 'chat', titulo: n > 1 ? `${n} mensagens novas no chat` : `Mensagem de ${nome}`, texto: n > 1 ? `${nome}: ${texto}` : texto, link: '/chat' }];
  });

  readonly avisos = computed<Aviso[]>(() => [...this.avisoChat(), ...this.avisosMes()]);

  private avisosMes = computed<Aviso[]>(() => {
    const s = this.s;
    const mes = s.mes();
    if (mes !== mesAtual()) return [];
    const h = hoje();
    const r = s.resumo();
    const l: Aviso[] = [];

    for (const c of s.contasMes()) {
      if (c.pago) continue;
      const d = diffDias(h, c.vencimento);
      if (d < 0)
        l.push({ id: `venc-${c.ref_id}-${mes}`, nivel: 'perigo', icone: 'error', titulo: `${c.descricao} vencida`, texto: `${moeda(c.valor)} venceu há ${-d} dia(s).`, link: '/contas' });
      else if (d <= 3)
        l.push({ id: `avencer-${c.ref_id}-${mes}`, nivel: 'alerta', icone: 'alarm', titulo: `${c.descricao} vence ${d === 0 ? 'hoje' : `em ${d} dia(s)`}`, texto: `Valor: ${moeda(c.valor)}.`, link: '/contas' });
    }

    const velhas = s.contasBancarias().filter((c) => c.ativo && diffDias(c.atualizado_em, h) > 7);
    if (velhas.length)
      l.push({
        id: `saldos-${mes}`, nivel: 'info', icone: 'account_balance', titulo: 'Atualize os saldos dos bancos',
        texto: `${velhas.map((c) => c.nome).join(', ')} sem atualizar há mais de uma semana.`, link: '/saldos',
      });

    for (const c of s.cartoesAtivos()) {
      const aberta = mesFatura(h, c);
      const fechou = inicioFatura(aberta, c);
      const fech = fechou === h ? h : fechamentoFatura(aberta, c);
      const d = diffDias(h, fech);
      if (d <= 3) {
        const fm = mesFatura(addDias(fech, -1), c);
        const total =
          soma(s.gastos().filter((g) => g.cartao_id === c.id && g.fatura_mes === fm), (g) => g.valor) +
          soma(fixasNaFatura(fm, c, s.recorrenciasPrev(), s.pagamentos()), (f) => f.valor);
        // fecha hoje: a projeção já olharia o ciclo seguinte
        const proj = d > 0 ? faturaProjetada(c, s.gastos(), s.recorrenciasPrev(), h) : null;
        const ritmo = proj && proj.mes === fm && proj.projetada > total + 1 ? ` No ritmo atual, fecha em ${moeda(proj.projetada)}.` : '';
        l.push({ id: `fech-${c.id}-${mes}`, nivel: 'info', icone: 'credit_card', titulo: `Fatura ${c.nome} fecha ${d === 0 ? 'hoje' : `em ${d} dia(s)`}`, texto: total ? `Parcial: ${moeda(total)}.${ritmo}` : 'Compras do dia do fechamento em diante vão para a próxima fatura.', link: '/cartoes' });
      } else if (diffDias(fechou, h) <= 2) {
        const prox = nomeMes(aberta);
        l.push({ id: `melhor-${c.id}-${mes}`, nivel: 'info', icone: 'event_available', titulo: `${c.nome}: melhor época de compra`, texto: `A fatura fechou; compras agora só entram na fatura de ${prox}.`, link: '/cartoes' });
      }
    }

    for (const o of s.orcamentosStatus()) {
      if (o.nivel === 'estourado')
        l.push({ id: `orc100-${o.orcamento.id}-${mes}`, nivel: 'perigo', icone: 'flag', titulo: `Orçamento estourado: ${o.nome}${o.pagamento ? ` (${o.pagamento})` : ''}`, texto: `${moeda(o.gasto)} de ${moeda(o.orcamento.valor)} (${o.pct}%).`, link: '/orcamentos' });
      else if (o.nivel === 'alerta')
        l.push({ id: `orcal-${o.orcamento.id}-${mes}`, nivel: 'alerta', icone: 'warning', titulo: `${o.nome}${o.pagamento ? ` (${o.pagamento})` : ''} em ${o.pct}% do orçamento`, texto: `Restam ${moeda(o.orcamento.valor - o.gasto)} no mês.`, link: '/orcamentos' });
    }

    const pv = s.previsao();
    if (r.entradas > 0 && r.saldo >= 0 && pv && pv.sobra < 0)
      l.push({ id: `prev-${mes}-${Math.floor(-pv.sobra / 100)}`, nivel: 'alerta', icone: 'trending_down', titulo: 'No ritmo atual, o mês fecha no vermelho',
        texto: `Previsão para o dia ${diasNoMes(mes)}: ${moeda(pv.sobra)}. Dá para gastar até ${moeda(pv.porDia)} por dia até lá.`, link: '/' });
    // por recebimento: salário que não cobre as contas dele (ainda por vir)
    if (s.modeloRecebimento())
      for (const g of s.recebimentos().filter((g) => g.sobra < 0 && g.aPagar > 0 && g.data >= h))
        l.push({ id: `rec-${g.data}-${Math.floor(-g.sobra / 50)}`, nivel: 'alerta', icone: 'payments', titulo: `${g.nome} de ${g.data.slice(8)}/${g.data.slice(5, 7)} não cobre as contas dele`,
          texto: `Faltam ${moeda(-g.sobra)}: contas ${moeda(g.total)}${g.reservado ? ` + orçamentos ${moeda(g.reservado)}` : ''} para ${moeda(g.recebe)}.`, link: '/contas' });
    if (r.entradas > 0 && r.saldo < 0)
      l.push({ id: `saldo-${mes}`, nivel: 'perigo', icone: 'trending_down', titulo: 'Saldo do mês negativo', texto: `As saídas superam as entradas em ${moeda(-r.saldo)}.`, link: '/resumo' });
    else if (s.meta() && !s.meta()!.ok) {
      const m = s.meta()!;
      l.push({ id: `meta-sobra-${mes}`, nivel: 'alerta', icone: 'savings', titulo: `Sobra abaixo da meta de ${m.meta}%`, texto: `Previsto sobrar ${m.prevista}% (${moeda(r.saldo)}). Faltam ${moeda(m.falta)} para os ${moeda(m.alvo)}.`, link: '/resumo' });
    }

    for (const b of s.beneficiosAtivos()) {
      const { saldo } = saldoBeneficio(b, s.usoBeneficios(), mes, s.cobrancasBeneficio());
      if (b.valor_mensal > 0 && saldo < b.valor_mensal * 0.1)
        l.push({ id: `benef-${b.id}-${mes}`, nivel: 'alerta', icone: 'restaurant', titulo: `${b.nome} quase no fim`, texto: `Saldo: ${moeda(saldo)}.`, link: '/beneficios' });
    }

    for (const c of s.cofrinhos()) {
      const g = s.guardadoPorCofrinho().get(c.id) ?? 0;
      if (c.meta > 0 && g >= c.meta)
        l.push({ id: `meta-${c.id}`, nivel: 'sucesso', icone: 'celebration', titulo: `Meta atingida: ${c.nome}`, texto: `Vocês guardaram ${moeda(g)}!`, link: `/cofrinhos/${c.id}` });
    }

    for (const v of variaveisAcima(s.recorrencias(), s.valoresFixas(), mes))
      l.push({ id: `var-${v.r.id}-${v.mes}`, nivel: 'alerta', icone: 'trending_up', titulo: `${v.r.descricao} veio ${v.pct}% acima da média`, texto: `${moeda(v.valor)} contra média de ${moeda(v.media)}.`, link: '/contas' });

    for (const a of s.aumentos())
      l.push({ id: `aum-${a.chave}-${mes}`, nivel: 'alerta', icone: 'price_change', titulo: `${a.descricao} subiu ${a.pct}%`, texto: `De ${moeda(a.antes)} para ${moeda(a.agora)} (${moeda((a.agora - a.antes) * 12)} a mais por ano).`, link: '/assinaturas' });
    for (const x of reajustesNoMes(s.recorrencias(), mes))
      l.push({ id: `reaj-${x.r.id}`, nivel: 'info', icone: 'price_change', titulo: `${x.r.descricao} subiu ${x.pct}%`, texto: `De ${moeda(x.antes)} para ${moeda(x.r.valor)} a partir deste mês.`, link: '/assinaturas' });

    for (const c of categoriasAcima(s.gastosMes(), s.gastosAnteriores(), s.catMap()))
      l.push({ id: `cat-${c.id}-${mes}`, nivel: 'alerta', icone: 'trending_up', titulo: `${c.nome} ${c.acima}% acima do normal`, texto: `${moeda(c.total)} no mês contra média de ${moeda(c.media)} nos meses anteriores.`, link: '/relatorios' });

    for (const c of categoriasNoRitmo(s.gastosMes(), s.gastosAnteriores(), s.catMap(), mes, h))
      l.push({ id: `ritmo-${c.id}-${mes}`, nivel: 'alerta', icone: 'speed', titulo: `${c.nome} acelerado`, texto: `Já foram ${moeda(c.total)}. No ritmo, fecha o mês em ${moeda(c.projetado)} (média ${moeda(c.media)}).`, link: '/relatorios' });

    for (const x of gastosIncomuns(s.gastosMes(), s.gastosAnteriores(), h))
      l.push({ id: `incomum-${x.g.id}`, nivel: 'alerta', icone: 'error_outline', titulo: `${x.g.descricao} de ${moeda(x.g.valor)}`, texto: `${x.vezes.toLocaleString('pt-BR')}× o normal (costuma ser ${moeda(x.media)}). Confira se está certo.`, link: '/gastos' });

    for (const x of s.sugestoesFixas())
      l.push({ id: `sugfixa-${x.chave}-${mes}`, nivel: 'info', icone: 'autorenew', titulo: `${x.descricao} todo mês`, texto: `Lançado nos últimos 3 meses (${moeda(x.valor)}). Vale virar conta fixa?`, link: '/contas' });

    for (const e of s.recorrencias().filter((x) => x.tipo === 'entrada' && ativaNoMes(x, mes))) {
      const data = dataEntrada(e, mes);
      if (diffDias(data, h) > 2 && !s.pagamentos().some((p) => p.ref_id === e.id && p.mes === mes))
        l.push({ id: `entr-${e.id}-${mes}`, nivel: 'info', icone: 'payments', titulo: `${e.descricao} não confirmada`, texto: `Prevista para ${data.slice(8)}/${data.slice(5, 7)}. Marque como recebida.`, link: '/entradas' });
    }

    const dups = duplicados(s.gastosMes());
    if (dups.length)
      l.push({ id: `dup-${dups.map((p) => p[1].id).join()}`, nivel: 'alerta', icone: 'content_copy', titulo: dups.length > 1 ? `${dups.length} gastos possivelmente duplicados` : `${dups[0][0].descricao} lançado duas vezes?`, texto: 'Mesmo valor e descrição com até 1 dia de diferença. Confira em Gastos.', link: '/gastos' });

    const ordem: Record<NivelAviso, number> = { perigo: 0, alerta: 1, info: 2, sucesso: 3 };
    return l.sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
  });

  readonly naoLidas = computed(() => this.avisos().filter((a) => !this.lidas().includes(a.id)));

  readonly dicas = computed<Dica[]>(() => {
    const s = this.s;
    const r = s.resumo();
    const l: Dica[] = [];
    const atual = porCategoria(s.gastosMes(), s.catMap());
    const anterior = new Map(porCategoria(s.gastosMesAnterior(), s.catMap()).map((c) => [c.id, c.total]));

    if (atual[0] && r.consumo > 0)
      l.push({ icone: atual[0].icone, titulo: `${atual[0].nome} lidera os gastos`, texto: `${atual[0].pct}% de tudo que foi gasto no mês (${moeda(atual[0].total)}).` });

    for (const c of atual) {
      const ant = anterior.get(c.id) ?? 0;
      if (ant > 0 && c.total - ant > 50 && c.total / ant >= 1.3)
        l.push({ icone: 'trending_up', titulo: `${c.nome} subiu ${variacao(c.total, ant).replace('▲ ', '').replace('+', '')}`, texto: `De ${moeda(ant)} para ${moeda(c.total)} em relação ao mês passado.` });
    }

    if (r.entradas > 0) {
      const taxa = pct(r.saldo, r.entradas);
      if (taxa < 10)
        l.push({ icone: 'track_changes', titulo: 'Sobra baixa no mês', texto: `Sobra prevista de ${taxa}% das entradas. O ideal é ao menos 20%: olhe as maiores categorias.` });
      else if (taxa >= 20)
        l.push({ icone: 'savings', titulo: `Sobra de ${taxa}% prevista`, texto: `Que tal mandar ${moeda(r.saldo)} para um cofrinho logo que o salário cair?` });
      if (r.faturas / r.entradas > 0.4)
        l.push({ icone: 'credit_card', titulo: 'Cartão pesando', texto: `As faturas são ${pct(r.faturas, r.entradas)}% das entradas. Cuidado com novas parcelas.` });
    }

    const pequenos = s.gastosMes().filter((g) => g.valor < 30);
    if (pequenos.length >= 15)
      l.push({ icone: 'coffee', titulo: 'Gastos pequenos somam', texto: `${pequenos.length} gastos abaixo de R$ 30 somaram ${moeda(soma(pequenos, (g) => g.valor))} no mês.` });

    if (!s.orcamentos().length)
      l.push({ icone: 'flag', titulo: 'Defina orçamentos', texto: 'Com limites por categoria o app avisa antes de estourar.' });

    for (const c of s.cofrinhos()) {
      const g = s.guardadoPorCofrinho().get(c.id) ?? 0;
      const aporte = aporteMensal(c.meta, g, c.prazo, s.mes());
      if (aporte) l.push({ icone: c.icone, titulo: `Meta ${c.nome}`, texto: `Guarde ${moeda(aporte)} por mês para chegar no prazo.` });
    }

    const dia = new Date().getDate();
    l.push(GERAIS[dia % GERAIS.length]);
    return l;
  });

  constructor() {
    effect(() => {
      if (!this.prefs.versao()) return;
      untracked(() => {
        this.lidas.set(JSON.parse(localStorage.getItem('cfp.lidas') ?? '[]'));
        this.dispensados.set(JSON.parse(localStorage.getItem('cfp.dispensados') ?? '[]'));
      });
    });
    // só com tudo carregado: no meio da carga as contas pagas ainda aparecem em aberto
    effect(() => this.s.pronto() && this.notificarSistema(this.naoLidas()));
  }

  dispensar(id: string) {
    const l = [...this.dispensados(), id].slice(-200);
    this.dispensados.set(l);
    localStorage.setItem('cfp.dispensados', JSON.stringify(l));
    const lidas = [...new Set([...this.lidas(), id])].slice(-300);
    this.lidas.set(lidas);
    localStorage.setItem('cfp.lidas', JSON.stringify(lidas));
  }

  marcarLidas() {
    const ids = [...new Set([...this.lidas(), ...this.avisos().map((a) => a.id)])].slice(-300);
    this.lidas.set(ids);
    localStorage.setItem('cfp.lidas', JSON.stringify(ids));
  }

  readonly permissao = signal(typeof Notification !== 'undefined' ? Notification.permission : 'denied');

  async pedirPermissao() {
    if (typeof Notification === 'undefined') return;
    this.permissao.set(await Notification.requestPermission());
    // permitir já inscreve o aparelho: sem isso os avisos só saem com o app aberto
    if (this.permissao() === 'granted' && this.push.disponivel) await this.push.ativar().catch((e) => console.error('push', e));
    if (this.s.pronto()) this.notificarSistema(this.naoLidas());
  }

  /** Ligado por padrão: quem nunca respondeu recebe o pedido no primeiro toque (o navegador exige um gesto), uma vez por aparelho */
  pedirNoPrimeiroToque() {
    if (!this.push.disponivel || this.permissao() !== 'default' || localStorage.getItem('cfp.push.pedido')) return;
    document.addEventListener('click', () => {
      localStorage.setItem('cfp.push.pedido', '1');
      void this.pedirPermissao();
    }, { once: true, capture: true });
  }

  private async notificarSistema(avisos: Aviso[]) {
    if (this.permissao() !== 'granted') return;
    const chave = `cfp.notificadas.${hoje()}`;
    const ja: string[] = JSON.parse(localStorage.getItem(chave) ?? '[]');
    const novos = avisos.filter((a) => a.nivel !== 'info' && !ja.includes(a.id));
    if (!novos.length) return;
    localStorage.setItem(chave, JSON.stringify([...ja, ...novos.map((a) => a.id)]));
    const reg = await navigator.serviceWorker?.getRegistration();
    for (const a of novos.slice(0, 3)) {
      const op = { body: a.texto, icon: 'icons/icon-192x192.png', tag: a.id };
      if (reg) reg.showNotification(a.titulo, op);
      else new Notification(a.titulo, op);
    }
  }
}
