import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { addMeses, fimMes, hoje, mesAtual, mesFatura, mesesEntre, nomeMes } from '../core/datas';
import { contasDoMes, faturaDoMes, noMes, orcamentosNoMes, proximosMeses, resumoMes, statusOrcamentos } from '../core/financas';
import { BrlPipe, MesPipe, parseValor, soma } from '../core/formato';
import { Cartao, Entrada, Gasto, Pagamento, Plano } from '../core/models';
import { Store } from '../core/store';
import { q, supabase } from '../core/supabase';
import { Barras, Coluna } from '../shared/graficos';
import { Icon } from '../shared/icon';
import { Sheet } from '../shared/sheet';
import { Toast } from '../shared/toast';
import { normalizar } from '../core/texto';
import { Moeda } from '../shared/moeda';

interface FormPlano {
  id?: string;
  tipo: 'entrada' | 'saida';
  descricao: string;
  valor: string;
  mes: string;
  anual: boolean;
}

/** gasto do dia a dia: débito ou cartão, fora de parcelamento */
const diaADia = (g: Gasto) => (g.forma === 'debito' || g.forma === 'cartao') && !g.parcelamento_id;

@Component({
  imports: [Moeda, BrlPipe, MesPipe, FormsModule, RouterLink, Sheet, Icon, Barras],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head">
        <h1>Planejamento</h1>
        <div class="acts">
          <button class="btn ghost sm" type="button" (click)="novo()"><app-icon name="add" [size]="16" />Evento</button>
          <button class="btn sm" type="button" (click)="simAberto.set(true)"><app-icon name="shopping_cart" [size]="16" />Posso comprar?</button>
        </div>
      </div>

      <div class="seg abas" role="tablist" aria-label="Planejamento">
        <button type="button" role="tab" [class.on]="aba() === 'projecao'" [attr.aria-selected]="aba() === 'projecao'" (click)="trocarAba('projecao')">Projeção</button>
        <button type="button" role="tab" [class.on]="aba() === 'eventos'" [attr.aria-selected]="aba() === 'eventos'" (click)="trocarAba('eventos')">
          Eventos @if (planos().length) { <span class="n">{{ planos().length }}</span> }</button>
      </div>

      @if (aba() === 'projecao') {
        @if (resultado(); as r) {
          <div class="veredito" [class]="r.nivel">
            <app-icon [name]="icone(r.nivel)" [size]="22" [fill]="true" />
            <div class="grow">
              <b>{{ veredito(r.nivel) }}</b>
              <p class="small">Compra de {{ r.n }}x {{ r.parcela | brl }} marcada nos meses abaixo.</p>
            </div>
            <button class="btn ghost sm" type="button" (click)="simAberto.set(true)">Ver</button>
            <button class="btn ghost sm" type="button" (click)="sim.set([])" aria-label="Limpar simulação"><app-icon name="close" [size]="16" /></button>
          </div>
        }

        @if (!dados()) {
          <div class="card empty"><span class="big">⏳</span>Carregando...</div>
        } @else {
          <section class="card resumo">
            <div class="rl">
              <div><div class="small muted" title="Soma das sobras previstas a partir deste mês, sem o saldo que já está no banco">Acumulado em 12 meses</div>
                <b class="grande" [class.neg]="final() < 0" [class.pos]="final() >= 0">{{ final() | brl }}</b></div>
              @if (pior(); as p) {
                <div class="small muted dirr">Mês mais apertado<br /><span class="cap">{{ p.mes | mes: true }}</span>&ngsp;<b [class.neg]="p.saldo < 0">{{ p.saldo | brl }}</b></div>
              }
            </div>
            <label class="check small">
              <input type="checkbox" [checked]="estimar()" (change)="estimar.set(!estimar())" />
              <span>Incluir dia a dia <span class="muted">(média {{ media() | brl }}/mês, {{ mediaTxt() }})</span></span>
            </label>
          </section>

          <section class="card">
            <div class="list">
              @for (m of projecao(); track m.mes) {
                <button type="button" class="row" (click)="aberto.set(aberto() === m.mes ? null : m.mes)" [attr.aria-expanded]="aberto() === m.mes">
                  <div class="grow">
                    <div class="t cap">{{ m.mes | mes }}</div>
                    <div class="s">+{{ m.entradas | brl }} · −{{ m.saidas | brl }}@if (m.planos.length) { · {{ m.planos.length }} {{ m.planos.length > 1 ? 'eventos' : 'evento' }} }</div>
                  </div>
                  <div class="v">
                    <span [class.neg]="m.saldo < 0" [class.pos]="m.saldo >= 0">{{ m.saldo | brl }}</span>
                    <div class="s" [class.neg]="m.acumulado < 0">acum. {{ m.acumulado | brl }}</div>
                    @if (resultado()?.porMes?.get(m.mes); as p) { <div class="s simu">compra −{{ p | brl }}</div> }
                  </div>
                </button>
                @if (aberto() === m.mes) {
                  <div class="det">
                    <div><span>Entradas fixas</span><b>{{ m.fixas | brl }}</b></div>
                    <div><span>Entradas lançadas</span><b>{{ m.avulsas | brl }}</b></div>
                    <div><span>Contas fixas</span><b>{{ m.contas | brl }}</b></div>
                    <div><span>Faturas de cartão</span><b>{{ m.faturas | brl }}</b></div>
                    <div><span>Débitos já lançados</span><b>{{ m.debitos | brl }}</b></div>
                    @if (m.reservado) {
                      <div><span>Reservado em orçamentos</span><b>{{ m.reservado | brl }}</b></div>
                    }
                    @if (estimar()) {
                      <div><span>Gastos do dia a dia (estimativa)</span><b>{{ m.variavel | brl }}</b></div>
                    }
                    @for (p of m.planos; track p.id) {
                      <button type="button" class="plano" (click)="editar(p)">
                        <span class="tit"><app-icon [name]="p.tipo === 'entrada' ? 'add' : 'remove'" [size]="16" />{{ p.descricao }}@if (p.anual) { <app-icon name="autorenew" [size]="14" /> }</span>
                        <b [class.pos]="p.tipo === 'entrada'" [class.neg]="p.tipo === 'saida'">{{ p.valor | brl }}</b>
                      </button>
                    }
                    <div class="bts">
                      <button class="btn ghost sm" type="button" (click)="novo(m.mes)">+ Evento em {{ m.mes | mes: true }}</button>
                      <button class="btn ghost sm" type="button" (click)="copiar(m.mes)"><app-icon name="content_copy" [size]="16" />Copiar de {{ anterior(m.mes) | mes: true }}</button>
                    </div>
                  </div>
                }
              }
            </div>
          </section>

          <details class="card mais" [open]="verGrafico()" (toggle)="lembrarGrafico($event)">
            <summary><app-icon name="bar_chart" [size]="18" />Gráfico<span class="small muted">entradas x saídas</span></summary>
            <app-barras [colunas]="colunas()" />
          </details>

          <details class="card mais">
            <summary><app-icon name="help" [size]="18" />Como ler<span class="small muted">sobra, acumulado e compra</span></summary>
            <ul class="ler small">
              <li><b>Sobra do mês</b> = entradas previstas − saídas previstas. Entradas: salário e entradas fixas, entradas lançadas e eventos. Saídas: contas fixas, faturas no mês do vencimento, débitos lançados, reservas de orçamento, eventos e, se marcado, o dia a dia estimado.</li>
              <li><b>Acumulado</b> soma as sobras a partir deste mês. Ele começa do zero, sem o saldo que já está no banco: negativo quer dizer que, no período, sai mais do que entra.</li>
              <li><b>A compra</b> entra como gasto extra: no cartão, cada parcela vai para a fatura do mês em que vence; no Pix/débito, uma por mês a partir de hoje. A lista mostra a sobra antes → depois em cada mês com parcela.</li>
              <li><b>Cabe</b>: todo mês com parcela segue positivo. <b>Aperta</b>: algum mês fica negativo, mas o total dos 12 meses fecha positivo. <b>Não cabe</b>: o total dos 12 meses fica negativo.</li>
              <li>Tudo negativo? Confira o dia a dia estimado (desmarque para ver só o que é fixo) e se as entradas fixas estão cadastradas.</li>
            </ul>
          </details>
        }
      } @else {
        @if (provisao().itens.length) {
          <section class="card resumo">
            <div class="rl">
              <div><div class="small muted" title="Contas anuais (IPVA, IPTU, seguro, matrícula) e eventos planejados: quanto guardar por mês até a data">Separar todo mês</div>
                <b class="grande">{{ provisao().total | brl }}</b></div>
              <div class="small muted dirr">para {{ provisao().itens.length }} {{ provisao().itens.length > 1 ? 'saídas' : 'saída' }}<br />até a data de cada uma</div>
            </div>
          </section>
        }
        <section class="card list">
          @for (x of eventos(); track x.p.id) {
            <div class="row">
              <button type="button" class="grow ev" (click)="editar(x.p)">
                <div class="t">{{ x.p.descricao }}@if (x.p.anual) {&ngsp;<app-icon name="autorenew" [size]="14" title="Repete todo ano" /> }</div>
                <div class="s" [title]="x.prov ? 'Guardar ' + (x.prov.porMes | brl) + (x.prov.meses > 1 ? ' por mês durante ' + x.prov.meses + ' meses' : ' este mês') : ''"><span class="cap">{{ x.mes | mes }}</span>@if (x.prov; as v) { · {{ v.porMes | brl }}/mês }</div>
              </button>
              <div class="v">
                <b class="num" [class.pos]="x.p.tipo === 'entrada'" [class.neg]="x.p.tipo === 'saida'">{{ x.p.tipo === 'entrada' ? '+' : '−' }}{{ x.p.valor | brl }}</b>
                @if (x.prov; as v) {
                  @if (v.cofrinho; as c) {
                    <a class="s" [routerLink]="['/cofrinhos', c.id]">Ver cofrinho</a>
                  } @else {
                    <button type="button" class="btn ghost sm" (click)="criarCofrinho(x.p, v.mes)">Criar cofrinho</button>
                  }
                }
              </div>
            </div>
          } @empty {
            <div class="empty"><app-icon class="big" name="event" [size]="40" />Nenhum evento planejado.<br />
              <span class="small">Entradas ou saídas fora do comum (13º, IPVA, viagem) entram na projeção do mês. As saídas mostram quanto separar por mês até a data.</span>
              <button class="btn sm" type="button" (click)="novo()">Novo evento</button>
            </div>
          }
        </section>
      }
    </div>

    <app-sheet [(open)]="simAberto" titulo="Posso comprar?">
      <form class="form sim" (ngSubmit)="simular()">
        <div class="campos">
          <label class="field"><span>Valor total</span><input name="sv" moeda inputmode="numeric" placeholder="0,00" [(ngModel)]="simValor" /></label>
          <label class="field"><span>Parcelas</span><input name="sp" type="number" min="1" max="120" [(ngModel)]="simParcelas" /></label>
          <label class="field"><span>Pagamento</span>
            <select name="sf" [(ngModel)]="simPagamento">
              @for (c of s.cartoesAtivos(); track c.id) { <option [ngValue]="c.id">{{ c.nome }}</option> }
              <option ngValue="debito">Pix/Débito</option>
            </select>
          </label>
        </div>
        <div class="bts">
          <button class="btn sm" type="submit">Simular</button>
          @if (sim().length) { <button class="btn ghost sm" type="button" (click)="sim.set([])">Limpar</button> }
        </div>
        @if (resultado(); as r) {
          <div class="veredito" [class]="r.nivel">
            <app-icon [name]="icone(r.nivel)" [size]="22" [fill]="true" />
            <div>
              <b>{{ veredito(r.nivel) }}</b>
              <p class="small">
                @if (r.nivel === 'ok') {
                  Todos os meses com parcela continuam com sobra.
                } @else if (r.nivel === 'aperta') {
                  {{ r.negativos.join(', ') }} {{ r.negativos.length > 1 ? 'ficam' : 'fica' }} no vermelho; a sobra dos outros meses cobre.
                } @else if (r.finalAntes < 0) {
                  Mesmo sem a compra, a previsão fecha os 12 meses em {{ r.finalAntes | brl }}. A compra aumenta esse buraco.
                } @else {
                  Com ela, a previsão fecha os 12 meses em {{ r.finalDepois | brl }}.
                }
              </p>
            </div>
          </div>
          <div class="sim-res">
            <div><span>Parcelas</span><b>{{ r.n }}x de {{ r.parcela | brl }}</b></div>
            <div><span>Sobra em 12 meses</span><b><span [class.neg]="r.finalAntes < 0">{{ r.finalAntes | brl }}</span> → <span [class.neg]="r.finalDepois < 0">{{ r.finalDepois | brl }}</span></b></div>
            @for (x of r.meses; track x.mes) {
              <div class="m"><span class="cap">{{ x.mes | mes: true }} · −{{ x.parcela | brl }}</span>
                <b><span [class.neg]="x.antes < 0">{{ x.antes | brl }}</span> → <span [class.neg]="x.depois < 0" [class.pos]="x.depois >= 0">{{ x.depois | brl }}</span></b></div>
            }
            @if (r.fora > 0.005) {
              <p class="small muted">{{ r.fora | brl }} caem depois dos 12 meses mostrados.</p>
            }
          </div>
          <p class="small muted">A compra fica marcada na projeção até limpar. Sobra antes → depois em cada mês com parcela.</p>
        } @else if (!dados()) {
          <p class="small muted">Carregando a projeção...</p>
        }
      </form>
    </app-sheet>

    <app-sheet [(open)]="sheet" [titulo]="form.id ? 'Editar evento' : 'Novo evento'">
      <form class="form" (ngSubmit)="salvar()">
        <div class="seg">
          <button type="button" [class.on]="form.tipo === 'saida'" (click)="form.tipo = 'saida'">Saída</button>
          <button type="button" [class.on]="form.tipo === 'entrada'" (click)="form.tipo = 'entrada'">Entrada</button>
        </div>
        <label class="field"><span>Descrição</span><input name="descricao" [(ngModel)]="form.descricao" placeholder="Ex.: IPVA, 13º, viagem" /></label>
        <div class="grid2">
          <label class="field"><span>Valor</span><input name="valor" moeda inputmode="numeric" [(ngModel)]="form.valor" placeholder="0,00" /></label>
          <label class="field"><span>Mês</span><input name="mes" type="month" [(ngModel)]="form.mes" /></label>
        </div>
        <label class="check"><input name="anual" type="checkbox" [(ngModel)]="form.anual" />Repete todo ano (13º, férias, IR, IPVA)</label>
        <button class="btn block" type="submit">Salvar</button>
        @if (form.id) {
          <button class="btn danger block" type="button" (click)="excluir()">Excluir</button>
        }
      </form>
    </app-sheet>
  `,
  styles: `
    .cap { text-transform: capitalize; }
    .check { cursor: pointer; }
    .det { display: flex; flex-direction: column; gap: 6px; padding: 4px 0 14px; border-bottom: 1px solid var(--line); font-size: 0.88rem; }
    .det > div, .plano { display: flex; justify-content: space-between; gap: 8px; }
    .det span { color: var(--ink-2); }
    .det b { font-variant-numeric: tabular-nums; }
    .plano { background: var(--card-2); border: 0; border-radius: 10px; padding: 8px 10px; font: inherit; color: inherit; cursor: pointer; text-align: left; }
    .plano span { color: var(--ink); }
    .bts { display: flex; gap: 8px; flex-wrap: wrap; }
    .sim { display: flex; flex-direction: column; gap: 10px; }
    .sim p { margin: 0; }
    .campos { display: grid; grid-template-columns: 1fr 90px; gap: 8px; }
    .campos label:last-child { grid-column: span 2; }
    @media (min-width: 720px) { .campos { grid-template-columns: 1fr 100px 1fr; } .campos label:last-child { grid-column: auto; } }
    .veredito { display: flex; gap: 10px; align-items: flex-start; padding: 10px 12px; border-radius: 12px; background: var(--card-2); }
    .veredito p { margin: 2px 0 0; color: var(--ink-2); }
    .veredito.ok app-icon { color: var(--ok); }
    .veredito.aperta app-icon { color: var(--warn); }
    .veredito.nao app-icon { color: var(--danger); }
    .sim-res { display: flex; flex-direction: column; gap: 4px; font-size: 0.88rem; }
    .sim-res > div { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 8px; }
    .sim-res > div > span { color: var(--ink-2); }
    .sim-res > div > b { margin-left: auto; font-variant-numeric: tabular-nums; }
    .sim-res .m { padding-left: 8px; border-left: 2px solid var(--line); }
    .simu { color: var(--warn); }
    .ler { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 6px; color: var(--ink-2); }
    .acts { display: flex; gap: 6px; flex-wrap: wrap; }
    .seg .n { font-size: 0.72rem; background: var(--card-2); border-radius: 99px; padding: 0 6px; }
    .veredito .grow { flex: 1; min-width: 0; }
    .veredito > .btn { flex: none; }
    .page > .veredito { margin-bottom: 12px; align-items: center; }
    .resumo .check { display: flex; gap: 8px; align-items: center; margin: 0; }
    .ev { background: none; border: 0; padding: 0; font: inherit; color: inherit; text-align: left; cursor: pointer; min-width: 0; }
    .list .v { text-align: right; display: flex; flex-direction: column; align-items: flex-end; gap: 2px; }
    .empty .btn { margin-top: 10px; }
  `,
})
export default class Planejamento {
  protected s = inject(Store);
  private toast = inject(Toast);

  protected estimar = signal(lerLocal('cfp.plan.estimar') !== '0');
  protected aberto = signal<string | null>(null);
  protected dados = signal<{ gastos: Gasto[]; entradas: Entrada[]; pagamentos: Pagamento[] } | null>(null);
  protected planos = signal<Plano[]>([]);
  protected sheet = signal(false);
  protected form: FormPlano = this.vazio();
  private req = 0;

  protected meses = computed(() => proximosMeses(this.s.mes(), 12));

  /**
   * Média do dia a dia (débito e cartão, sem parcelas) dos até 3 meses anteriores desde o início da carteira.
   * Sem mês anterior, usa o que já foi gasto no mês.
   */
  protected media = computed(() => {
    const d = this.dados();
    if (!d) return 0;
    const ini = this.s.inicio();
    const meses = [1, 2, 3].map((k) => addMeses(this.s.mes(), -k)).filter((m) => !ini || m >= ini);
    const doDia = d.gastos.filter(diaADia);
    if (!meses.length) return soma(doDia.filter((g) => noMes(g.data, this.s.mes())), (g) => g.valor);
    return soma(doDia.filter((g) => meses.some((m) => noMes(g.data, m))), (g) => g.valor) / meses.length;
  });
  protected mediaTxt = computed(() => {
    const ini = this.s.inicio();
    const n = [1, 2, 3].filter((k) => !ini || addMeses(this.s.mes(), -k) >= ini).length;
    return n === 0 ? 'gasto deste mês até agora' : n === 1 ? 'do mês anterior' : `dos últimos ${n} meses`;
  });

  /** compra simulada (Posso comprar?): parcelas como gastos de mentira na projeção */
  protected sim = signal<Gasto[]>([]);
  simValor = '';
  simParcelas = 1;
  simPagamento = this.s.cartaoPadrao()?.id ?? 'debito';

  protected projecao = computed(() => this.projetar(this.sim()));

  /** Antes x depois da compra simulada, mês a mês */
  protected resultado = computed(() => {
    const sim = this.sim();
    const depois = this.projecao();
    if (!sim.length || !depois.length) return null;
    const antes = this.projetar([]);
    const meses = depois
      .map((m, i) => ({ mes: m.mes, parcela: Math.round((antes[i].saldo - m.saldo) * 100) / 100, antes: antes[i].saldo, depois: m.saldo }))
      .filter((x) => x.parcela > 0.005);
    const finalAntes = antes.at(-1)!.acumulado;
    const finalDepois = depois.at(-1)!.acumulado;
    const negativos = meses.filter((x) => x.depois < 0).map((x) => nomeMes(x.mes, true));
    return {
      meses, finalAntes, finalDepois, negativos, n: sim.length, parcela: sim[0].valor,
      porMes: new Map(meses.map((x) => [x.mes, x.parcela])),
      fora: soma(sim, (g) => g.valor) - soma(meses, (x) => x.parcela),
      nivel: finalDepois < 0 ? 'nao' : negativos.length ? 'aperta' : 'ok',
    };
  });

  simular() {
    const total = parseValor(this.simValor);
    const n = Math.max(1, Math.min(120, Math.round(+this.simParcelas || 1)));
    if (!total) return this.toast.erro('Informe o valor');
    const c = this.s.cartoes().find((x) => x.id === this.simPagamento);
    const ini = [hoje(), this.s.mes()].sort()[1];
    this.sim.set(
      Array.from({ length: n }, (_, i) => {
        const data = addMeses(ini, i);
        return {
          id: `sim-${i}`, descricao: 'Simulação', categoria_id: null, valor: Math.round((total / n) * 100) / 100, data,
          forma: c ? 'cartao' : 'debito', cartao_id: c?.id ?? null, beneficio_id: null,
          fatura_mes: c ? addMeses(mesFatura(ini, c), i) : null,
          parcelamento_id: n > 1 ? 'sim' : null, parcela: n > 1 ? i + 1 : null, criado_por: null,
        } satisfies Gasto;
      }),
    );
  }

  /** Saídas planejadas daqui para frente (anual: a próxima vez): quanto guardar por mês até lá, contando o mês atual */
  protected provisao = computed(() => {
    const atual = mesAtual();
    const cofres = new Map(this.s.cofrinhos().map((c) => [normalizar(c.nome), c]));
    const itens = this.planos()
      .filter((p) => p.tipo === 'saida')
      .map((p) => {
        let mes = p.mes;
        if (p.anual) while (mes < atual) mes = addMeses(mes, 12);
        const meses = mesesEntre(atual, mes) + 1;
        return { p, mes, meses, porMes: Math.round((p.valor / meses) * 100) / 100, cofrinho: cofres.get(normalizar(p.descricao)) ?? null };
      })
      .filter((x) => x.mes >= atual)
      .sort((a, b) => a.mes.localeCompare(b.mes));
    return { itens, total: soma(itens, (x) => x.porMes) };
  });

  /** Eventos pela próxima data; saídas com o quanto separar por mês */
  protected eventos = computed(() => {
    const atual = mesAtual();
    const prov = new Map(this.provisao().itens.map((x) => [x.p.id, x]));
    return this.planos()
      .map((p) => {
        let mes = p.mes;
        if (p.anual) while (mes < atual) mes = addMeses(mes, 12);
        return { p, mes, prov: prov.get(p.id) ?? null };
      })
      .sort((a, b) => a.mes.localeCompare(b.mes));
  });

  /** Projeção (o principal) ou Eventos (cadastro e provisão) */
  protected aba = signal<'projecao' | 'eventos'>(lerLocal('cfp.plan.aba') === 'eventos' ? 'eventos' : 'projecao');
  trocarAba(a: 'projecao' | 'eventos') {
    this.aba.set(a);
    gravarLocal('cfp.plan.aba', a);
  }
  protected simAberto = signal(false);
  protected verGrafico = signal(lerLocal('cfp.plan.grafico') === '1');
  lembrarGrafico(e: Event) {
    const aberto = (e.target as HTMLDetailsElement).open;
    this.verGrafico.set(aberto);
    gravarLocal('cfp.plan.grafico', aberto ? '1' : '0');
  }
  protected icone = (n: string) => (n === 'ok' ? 'check_circle' : n === 'aperta' ? 'warning' : 'cancel');
  protected veredito = (n: string) => (n === 'ok' ? 'Cabe no orçamento' : n === 'aperta' ? 'Cabe, mas aperta' : 'Não cabe agora');

  async criarCofrinho(p: Plano, mes: string) {
    try {
      const id = await this.s.salvar('cofrinhos', { nome: p.descricao, meta: p.valor, prazo: mes, icone: 'event', cor: '#f59e0b' });
      this.toast.feito(`Cofrinho ${p.descricao} criado`, () => this.s.excluir('cofrinhos', id));
    } catch (e) {
      this.toast.erro(e);
    }
  }

  /** planos do mês, incluindo os anuais de anos anteriores no mesmo mês */
  private planosDoMes(mes: string) {
    return this.planos().filter((p) => p.mes === mes || (p.anual && p.mes < mes && p.mes.slice(5, 7) === mes.slice(5, 7)));
  }

  private projetar(extra: Gasto[]) {
    const d0 = this.dados();
    if (!d0) return [];
    const d = extra.length ? { ...d0, gastos: [...d0.gastos, ...extra] } : d0;
    const rec = this.s.recorrenciasPrev();
    const estimar = this.estimar();
    const media = this.media();
    const cartoes = new Map(this.s.cartoes().map((c) => [c.id, c]));
    let acumulado = 0;
    return this.meses().map((mes) => {
      const contas = contasDoMes(mes, rec, this.s.cartoes(), d.gastos, d.pagamentos, this.s.catMap());
      const avulsas = soma(d.entradas.filter((e) => noMes(e.data, mes)), (e) => e.valor);
      // orçamentos com reserva: o que falta gastar do limite entra como saída
      const orc = statusOrcamentos(orcamentosNoMes(this.s.orcamentos(), this.s.orcamentoValores(), mes, this.s.orcamentoFechados()), d.gastos, mes, this.s.catMap(), this.s.cartoes(), mesAtual());
      const reservado = soma(orc, (o) => o.reservado);
      const r = resumoMes(mes, d.gastos, avulsas, rec, contas, d.pagamentos, reservado, this.s.cartoes());
      const planos = this.planosDoMes(mes);
      const pe = soma(planos.filter((p) => p.tipo === 'entrada'), (p) => p.valor);
      const ps = soma(planos.filter((p) => p.tipo === 'saida'), (p) => p.valor);
      // já lançado no mês: débitos do mês e compras do cartão que caem na fatura dele.
      // A compra simulada fica fora: senão ela só trocava de lugar com a estimativa do dia a dia e o saldo não mudava
      const lancados = soma(
        d.gastos.filter((g) => diaADia(g) && !g.id.startsWith('sim-') &&(g.forma === 'debito' ? noMes(g.data, mes) : g.fatura_mes === faturaDoMes(mes, cartoes.get(g.cartao_id!) ?? ({} as Cartao)))),
        (g) => g.valor,
      );
      // reserva dos orçamentos já cobre parte do dia a dia estimado
      const variavel = estimar ? Math.max(media - lancados - reservado, 0) : 0;
      const entradas = r.entradas + pe;
      const saidas = r.saidas + ps + variavel;
      const saldo = entradas - saidas;
      acumulado += saldo;
      return {
        mes, planos, entradas, saidas, saldo, acumulado, variavel,
        reservado, fixas: r.entradasFixas, avulsas: r.entradasAvulsas, contas: r.contasFixas, faturas: r.faturas, debitos: r.avista,
      };
    });
  }

  protected final = computed(() => this.projecao().at(-1)?.acumulado ?? 0);
  protected pior = computed(() => {
    const l = this.projecao();
    return l.length ? l.reduce((m, x) => (x.saldo < m.saldo ? x : m)) : null;
  });
  protected colunas = computed<Coluna[]>(() =>
    this.projecao().map((m) => ({ rotulo: nomeMes(m.mes, true), a: m.entradas, b: m.saidas })),
  );

  constructor() {
    effect(() => {
      const ms = this.meses();
      this.s.mudou();
      if (!this.s.carteiraId()) return;
      untracked(() => this.carregar(ms[0], ms[ms.length - 1]));
    });
    effect(() => gravarLocal('cfp.plan.estimar', this.estimar() ? '1' : '0'));
    // vindo da lista de desejos: ?comprar=<valor>
    const v = inject(ActivatedRoute).snapshot.queryParamMap.get('comprar');
    if (v) {
      this.simValor = v.replace('.', ',');
      this.simular();
      this.aba.set('projecao');
      this.simAberto.set(true);
    }
  }

  private async carregar(ini: string, ultimo: string) {
    const r = ++this.req;
    try {
      const [d] = await Promise.all([this.s.historico(addMeses(ini, -3), fimMes(ultimo)), this.carregarPlanos(ini, ultimo)]);
      if (r === this.req) this.dados.set(d);
    } catch (e) {
      this.toast.erro(e);
    }
  }

  private async carregarPlanos(ini = this.meses()[0], ultimo = this.meses()[11]) {
    this.planos.set(
      await q<Plano[]>(
        supabase.from('planos').select('*').eq('carteira_id', this.s.carteiraId()!).or(`and(mes.gte.${ini},mes.lte.${ultimo}),and(anual.eq.true,mes.lte.${ultimo})`)
          .order('valor', { ascending: false }),
      ),
    );
  }

  private vazio(mes = this.s.mes()): FormPlano {
    return { tipo: 'saida', descricao: '', valor: '', mes: mes.slice(0, 7), anual: false };
  }

  novo(mes?: string) {
    this.form = this.vazio(mes);
    this.sheet.set(true);
  }

  editar(p: Plano) {
    this.form = { id: p.id, tipo: p.tipo, descricao: p.descricao, valor: String(p.valor).replace('.', ','), mes: p.mes.slice(0, 7), anual: !!p.anual };
    this.sheet.set(true);
  }

  async salvar() {
    const f = this.form;
    const valor = parseValor(f.valor);
    if (!f.descricao.trim() || !valor || !f.mes) return this.toast.erro('Preencha descrição, valor e mês');
    try {
      await this.s.salvar('planos', { id: f.id, tipo: f.tipo, descricao: f.descricao.trim(), valor, mes: `${f.mes}-01`, ...(f.anual || f.id ? { anual: f.anual } : {}) });
      await this.carregarPlanos();
      this.sheet.set(false);
      this.toast.ok('Evento salvo');
    } catch (e) {
      this.toast.erro(e);
    }
  }

  protected anterior = (mes: string) => addMeses(mes, -1);

  /** Repete no mês os eventos do mês anterior (os de mesma descrição já existentes ficam) */
  async copiar(mes: string) {
    const ant = addMeses(mes, -1);
    const id = this.s.carteiraId()!;
    try {
      const l = await q<Plano[]>(supabase.from('planos').select('*').eq('carteira_id', id).eq('mes', ant));
      const ja = new Set(this.planos().filter((p) => p.mes === mes).map((p) => p.descricao.toLowerCase()));
      const novos = l.filter((p) => !ja.has(p.descricao.toLowerCase()));
      if (!novos.length) return this.toast.erro(l.length ? 'Os eventos já estão neste mês' : `Nenhum evento em ${nomeMes(ant)}`);
      await q(supabase.from('planos').insert(novos.map((p) => ({ carteira_id: id, tipo: p.tipo, descricao: p.descricao, valor: p.valor, mes }))));
      await this.carregarPlanos();
      this.toast.ok(novos.length === 1 ? '1 evento copiado' : `${novos.length} eventos copiados`);
    } catch (e) {
      this.toast.erro(e);
    }
  }

  excluir() {
    const id = this.form.id;
    if (!id) return;
    this.planos.update((l) => l.filter((p) => p.id !== id));
    this.s.excluirAdiado('planos', id, 'Evento excluído', () => this.carregarPlanos());
    this.sheet.set(false);
  }
}

function lerLocal(k: string) {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
}

function gravarLocal(k: string, v: string) {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* sem armazenamento: só não lembra */
  }
}
