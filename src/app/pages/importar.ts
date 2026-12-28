import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { addMeses, dataNaFatura, diaNoMes, diffDias, inicioFatura, inicioMes, mesFatura, nomeMes } from '../core/datas';
import { LinhaBanco, conciliar, parecido } from '../core/conciliar';
import { ativaNoMes, fixasNaFatura } from '../core/financas';
import { ItemExtrato, Origem, faturaDoArquivo, lerExtrato, palpiteCategoria } from '../core/extrato';
import { BrlPipe, DiaPipe, MesPipe, soma } from '../core/formato';
import { Cartao, Gasto, Pagamento, Recorrencia } from '../core/models';
import { Store } from '../core/store';
import { extratoPendente } from '../core/arquivos';
import { lerTags, normalizar, regraPara } from '../core/texto';
import { q, supabase } from '../core/supabase';
import { Icon } from '../shared/icon';
import { Toast } from '../shared/toast';

type Grupo = 'novo' | 'conferir' | 'ok';

interface Linha extends ItemExtrato {
  i: number;
  ok: boolean;
  categoria_id: string | null;
  grupo: Grupo;
  /** o que já está no CFP e casou com a linha; id = gasto cujo valor dá para corrigir */
  cfp: { id: string | null; descricao: string; valor: number; data: string; nota?: string } | null;
  corrigir: boolean;
  /** parcela: lançar também as próximas */
  proximas: boolean;
  /** é uma conta fixa: no cartão já entra na fatura (acao = reajustar se o preço mudou); no débito acao = marcar como paga */
  fixa: { r: Recorrencia; mes: string; diferente: boolean; acao: boolean; reajuste: boolean } | null;
}

type Memoria = Record<string, { descricao: string; categoria_id: string | null }>;
/** memória antiga, só no aparelho: vai para as regras da carteira na primeira importação */
const MEMORIA = 'cfp.nubank';
const DEBITO = 'debito';

@Component({
  imports: [NgTemplateOutlet, FormsModule, RouterLink, BrlPipe, DiaPipe, MesPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="page">
      <div class="page-head"><h1>Importar fatura ou extrato</h1></div>

      <section class="card intro">
        <p class="small muted">
          Fatura do cartão ou extrato da conta em CSV (Nubank e outros bancos) ou OFX. Pagamentos ficam de fora, estornos e créditos da fatura
          abatem o total e o que já foi lançado no CFP vem desmarcado.
        </p>
        <label class="btn ghost block">
          <app-icon name="upload_file" [size]="20" />{{ arquivo() || 'Escolher arquivo CSV ou OFX' }}
          <input type="file" accept=".csv,.ofx,text/csv,application/x-ofx" hidden (change)="abrir($event)" />
        </label>
      </section>

      @if (linhas().length) {
        <div class="field">
          <span>Lançar como</span>
          <div class="chips wrap">
            @for (c of s.cartoesAtivos(); track c.id) {
              <button type="button" class="chip" [class.on]="destino() === c.id" (click)="escolher(c.id)">
                <i class="dot" [style.background]="c.cor"></i>{{ c.nome }}
              </button>
            }
            <button type="button" class="chip" [class.on]="destino() === debito" (click)="escolher(debito)">
              <app-icon name="payments" [size]="18" />Pix/Débito
            </button>
          </div>
          @if (!s.cartoesAtivos().length) {
            <p class="small muted">Para fatura de cartão, <a routerLink="/cartoes">cadastre o cartão</a> antes.</p>
          }
          @if (faturas(); as f) { <p class="small"><b>{{ cartao()!.nome }} · fatura de {{ f }}</b></p> }
        </div>

        <div class="contagem">
          <div class="stat"><div class="l">Vão entrar</div><div class="v">{{ novos().length }}</div></div>
          <div class="stat"><div class="l">Confira</div><div class="v">{{ conferir().length }}</div></div>
          <div class="stat"><div class="l">Já no CFP</div><div class="v">{{ ja().length }}</div></div>
        </div>
        @if (ignorados()) { <p class="small muted">{{ ignorados() }} pagamento(s) ignorado(s)</p> }

        @if (conferir().length) {
          <section class="card list">
            <h2>Confira ({{ conferir().length }})</h2>
            <p class="small muted">Parece que já está no CFP, mas com alguma diferença. Sem marcar nada, fica como está.</p>
            @for (x of conferir(); track x.i) {
              <div class="item">
                <div class="grow">
                  <ng-container [ngTemplateOutlet]="par" [ngTemplateOutletContext]="{ x }" />
                  @if (x.cfp?.id && x.cfp!.valor !== x.valor) {
                    <label class="check small">
                      <input type="checkbox" [checked]="x.corrigir" (change)="corrigir(x, $any($event.target).checked)" />
                      Corrigir no CFP para {{ x.valor | brl }}
                    </label>
                  }
                  @if (x.fixa; as fx) {
                    @if (!noCartao() || fx.diferente) {
                      <label class="check small">
                        <input type="checkbox" [checked]="fx.acao" (change)="alterarFixa(x.i, $any($event.target).checked)" />
                        @if (noCartao()) {
                          Conta fixa {{ fx.r.descricao }}: usar {{ x.valor | brl }} nesta fatura
                        } @else {
                          Marcar a conta {{ fx.r.descricao }} de {{ fx.mes | mes: true }} como paga
                        }
                      </label>
                      @if (noCartao() && fx.acao && !fx.r.variavel) {
                        <label class="check small">
                          <input type="checkbox" [checked]="fx.reajuste" (change)="alterarReajuste(x.i, $any($event.target).checked)" />
                          Preço novo daqui em diante (reajuste)
                        </label>
                      }
                    }
                  }
                  <label class="check small">
                    <input type="checkbox" [checked]="x.ok" (change)="lancarNovo(x, $any($event.target).checked)" />
                    Não é o mesmo: lançar como novo
                  </label>
                  @if (x.ok) { <ng-container [ngTemplateOutlet]="campos" [ngTemplateOutletContext]="{ x }" /> }
                </div>
              </div>
            }
          </section>
        }

        @if (novos().length) {
          <label class="field">
            <span>Marcadores para todos (opcional)</span>
            <input name="tags" autocomplete="off" placeholder="Ex.: viagem, reforma" [(ngModel)]="tags" />
          </label>

          <section class="card list">
            <h2>Vão entrar ({{ novos().length }})</h2>
            <p class="small muted">Não achei no CFP.</p>
            <div class="chips">
              <button type="button" class="chip" (click)="marcar(true)">Marcar todos</button>
              <button type="button" class="chip" (click)="marcar(false)">Desmarcar todos</button>
            </div>
            @for (x of novos(); track x.i) {
              <div class="item" [class.off]="!x.ok">
                <input type="checkbox" [checked]="x.ok" (change)="alterar(x.i, 'ok', $any($event.target).checked)" [attr.aria-label]="'Importar ' + x.titulo" />
                <div class="grow">
                  <div class="cab">
                    <span class="s">{{ dataDe(x) | dia }} · {{ x.titulo }}</span>
                    <b class="num">{{ x.valor | brl }}</b>
                  </div>
                  @if (x.valor < 0) { <span class="badge info">Estorno ou crédito: abate a fatura</span> }
                  <ng-container [ngTemplateOutlet]="campos" [ngTemplateOutletContext]="{ x }" />
                  @if (noCartao() && !x.parcela && x.valor > 0 && fixasSemLinha().length) {
                    <select class="ehfixa" aria-label="É uma conta fixa?" (change)="ehFixa(x, $any($event.target).value)">
                      <option value="">É uma conta fixa?</option>
                      @for (f of fixasSemLinha(); track f.id) { <option [value]="f.id">{{ f.descricao }}</option> }
                    </select>
                  }
                </div>
              </div>
            }
          </section>
        }

        @if (ja().length) {
          <details class="card list">
            <summary>Já no CFP ({{ ja().length }}): não precisa fazer nada</summary>
            @for (x of ja(); track x.i) {
              <div class="item">
                <div class="grow">
                  <ng-container [ngTemplateOutlet]="par" [ngTemplateOutletContext]="{ x }" />
                  <label class="check small">
                    <input type="checkbox" [checked]="x.ok" (change)="lancarNovo(x, $any($event.target).checked)" />
                    Lançar mesmo assim
                  </label>
                  @if (x.ok) { <ng-container [ngTemplateOutlet]="campos" [ngTemplateOutletContext]="{ x }" /> }
                </div>
              </div>
            }
          </details>
        }

        <div class="total card">
          <span class="muted small">{{ marcadas().length }} novo(s)</span>
          <b class="num">{{ total() | brl }}</b>
        </div>

        <button class="btn block" type="button" [disabled]="salvando() || (!marcadas().length && !acoes().length && !correcoes().length) || !destino()" (click)="importar()">
          Importar {{ marcadas().length }} gasto(s)@if (correcoes().length) {, corrigir {{ correcoes().length }} }@if (acoes().length) { e atualizar {{ acoes().length }} conta(s) fixa(s) }
        </button>
      }

      <ng-template #par let-x="x">
        <div class="par">
          <span class="muted small">Banco</span><span class="s">{{ x.titulo }} <span class="muted small">{{ x.data | dia }}</span></span><b class="num">{{ x.valor | brl }}</b>
          @if (x.cfp) {
            <span class="muted small">CFP</span><span class="s">{{ x.cfp.descricao }} <span class="muted small">{{ x.cfp.nota ?? (x.cfp.data | dia) }}</span></span><b class="num">{{ x.cfp.valor | brl }}</b>
          }
        </div>
      </ng-template>

      <ng-template #campos let-x="x">
        <div class="campos">
          <input [ngModel]="x.descricao" (ngModelChange)="alterar(x.i, 'descricao', $event)" aria-label="Descrição" />
          <select [ngModel]="x.categoria_id" (ngModelChange)="alterar(x.i, 'categoria_id', $event)" aria-label="Categoria">
            <option [ngValue]="null">Sem categoria</option>
            @for (c of s.catGasto(); track c.id) { <option [ngValue]="c.id">{{ c.nome }}</option> }
          </select>
        </div>
        @if (noCartao() && x.parcela && x.parcelas && x.parcela < x.parcelas) {
          <label class="check small">
            <input type="checkbox" [checked]="x.proximas" (change)="alterar(x.i, 'proximas', $any($event.target).checked)" />
            Parcela {{ x.parcela }}/{{ x.parcelas }}: lançar também as próximas {{ x.parcelas - x.parcela }}
          </label>
        }
      </ng-template>
    </div>
  `,
  styles: `
    .intro { display: flex; flex-direction: column; gap: 12px; }
    .total { display: flex; justify-content: space-between; align-items: center; gap: 8px; padding: 12px 14px; }
    .total b { font-size: 1.15rem; }
    .dot { width: 10px; height: 10px; border-radius: 50%; }
    .item { display: flex; gap: 10px; align-items: flex-start; padding: 12px 0; border-bottom: 1px solid var(--line); }
    .item:last-child { border-bottom: 0; }
    .item > input { margin-top: 2px; }
    .off { opacity: 0.5; }
    .contagem { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; margin-bottom: 12px; }
    .par { display: grid; grid-template-columns: auto minmax(0, 1fr) auto; gap: 2px 8px; align-items: baseline; width: 100%; }
    .par .s { overflow-wrap: anywhere; font-size: 0.9rem; }
    details summary { cursor: pointer; font-weight: 600; }
    section.card, details.card { margin-bottom: 12px; }
    .grow { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; }
    .cab { display: flex; justify-content: space-between; gap: 8px; width: 100%; }
    .cab .s { font-size: 0.8rem; color: var(--ink-2); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .campos { display: grid; grid-template-columns: 1fr; gap: 6px; width: 100%; }
    .ehfixa { width: 100%; min-height: 36px; padding: 4px 8px; }
    .campos input, .campos select { min-height: 38px; padding: 7px 10px; }
    @media (min-width: 720px) { .campos { grid-template-columns: 1fr 200px; } }
  `,
})
export default class Importar {
  protected s = inject(Store);
  private toast = inject(Toast);

  protected debito = DEBITO;
  protected arquivo = signal('');
  protected linhas = signal<Linha[]>([]);
  protected ignorados = signal(0);
  protected salvando = signal(false);
  tags = '';
  private origem = signal<Origem>('nubank');
  private escolhido = signal<string | null>(null);

  /** Cartão (id) ou débito: escolha do usuário; senão extrato de conta vai para débito e fatura para o cartão Nu/padrão */
  protected destino = computed(() => {
    const l = this.s.cartoesAtivos();
    const e = this.escolhido();
    if (e === DEBITO || l.some((c) => c.id === e)) return e;
    const a = this.doArquivo();
    if (a) return a.cartao.id;
    if (this.origem() === 'ofx-conta' || this.origem() === 'csv') return DEBITO;
    return (l.find((c) => /\bnu/i.test(c.nome)) ?? this.s.cartaoPadrao() ?? l.at(0))?.id ?? DEBITO;
  });
  private doArquivo = computed(() => faturaDoArquivo(this.arquivo(), this.s.cartoesAtivos()));
  protected cartao = computed(() => this.s.cartoesAtivos().find((c) => c.id === this.destino()) ?? null);
  protected noCartao = computed(() => !!this.cartao());

  protected novos = computed(() => this.linhas().filter((x) => x.grupo === 'novo'));
  protected conferir = computed(() => this.linhas().filter((x) => x.grupo === 'conferir'));
  protected ja = computed(() => this.linhas().filter((x) => x.grupo === 'ok'));
  /** contas fixas do cartão que nenhuma linha do arquivo pegou */
  protected fixasSemLinha = computed(() => {
    const c = this.cartao();
    const mes = this.alvo();
    if (!c || !mes) return [];
    const usadas = new Set(this.linhas().map((x) => x.fixa?.r.id));
    return this.s.recorrencias().filter((r) => r.tipo === 'conta' && r.cartao_id === c.id && ativaNoMes(r, mes) && !usadas.has(r.id));
  });
  protected correcoes = computed(() => this.linhas().filter((x) => x.corrigir));
  protected marcadas = computed(() => this.linhas().filter((x) => x.ok));
  protected acoes = computed(() => this.linhas().filter((x) => x.fixa?.acao));
  protected total = computed(() => soma(this.marcadas(), (x) => x.valor));
  /** Mês(es) de fatura em que os gastos caem pelo fechamento do cartão escolhido */
  protected faturas = computed(() => {
    const c = this.cartao();
    if (!c) return '';
    return [...new Set(this.linhas().map((x) => mesFatura(this.dataDe(x), c)))].sort().map((m) => nomeMes(m)).join(', ');
  });
  /** Fatura do arquivo: a mais comum entre as compras novas (sem parcela ou 1ª parcela) */
  private alvo = computed(() => {
    const c = this.cartao();
    if (!c) return null;
    const a = this.doArquivo();
    if (a && a.cartao.vencimento_dia === c.vencimento_dia) return a.mes;
    const n = new Map<string, number>();
    for (const x of this.linhas()) {
      if ((x.parcela ?? 1) > 1 || x.valor < 0) continue;
      const m = mesFatura(x.data, c);
      n.set(m, (n.get(m) ?? 0) + 1);
    }
    return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
  });

  /** Nubank data as parcelas seguintes no último dia do mês anterior, que pode cair na fatura passada: vão para o início da fatura do arquivo */
  protected dataDe(x: ItemExtrato) {
    const c = this.cartao();
    const alvo = this.alvo();
    if (!c || !alvo) return x.data;
    if (this.doArquivo()?.mes === alvo) return dataNaFatura(x.data, alvo, c);
    return (x.parcela ?? 1) === 1 || mesFatura(x.data, c) >= alvo ? x.data : inicioFatura(alvo, c);
  }

  async abrir(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const f = input.files?.[0];
    input.value = '';
    if (f) await this.carregar(f);
  }

  // solto na janela ou compartilhado com o app (Shell)
  private pendente = effect(() => {
    const f = extratoPendente();
    if (!f || !this.s.pronto()) return;
    extratoPendente.set(null);
    untracked(() => this.carregar(f));
  });

  async carregar(f: File) {
    try {
      const { itens, ignorados, origem } = lerExtrato(await f.text());
      if (!itens.length) throw new Error('Nenhum gasto encontrado no arquivo');
      await this.migrarMemoria();
      const regras = this.s.regras();
      const mem: Memoria = JSON.parse(localStorage.getItem(MEMORIA) ?? '{}');
      const historico = new Map(this.s.recentes().map((r) => [r.descricao.trim().toLowerCase(), r.categoria_id]));
      this.linhas.set(
        itens.map((x, i) => {
          const m = regras.find((r) => r.termo === x.chave) ?? mem[x.chave] ?? regraPara(x.titulo, regras);
          const descricao = m?.descricao ?? x.descricao;
          const categoria_id = m ? m.categoria_id : (historico.get(descricao.toLowerCase()) ?? palpiteCategoria(x.descricao, this.s.catGasto()) ?? palpiteCategoria(x.titulo, this.s.catGasto()));
          return { ...x, i, descricao, categoria_id, ok: true, grupo: 'novo' as const, cfp: null, corrigir: false, proximas: true, fixa: null };
        }),
      );
      this.ignorados.set(ignorados);
      this.origem.set(origem);
      this.escolhido.set(null);
      this.arquivo.set(f.name);
      await this.checar();
    } catch (e) {
      this.toast.erro(e);
    }
  }

  async escolher(id: string) {
    this.escolhido.set(id);
    await this.checar();
  }

  /** Separa o que é novo, o que já está no CFP e o que precisa de conferência */
  private async checar() {
    const c = this.cartao();
    const linhas = this.linhas().map((x): Linha => ({ ...x, ok: true, grupo: 'novo', cfp: null, corrigir: false, fixa: null }));
    if (!linhas.length) return;
    try {
      if (c) await this.casarCartao(c, linhas);
      else await this.casarDebito(linhas);
      this.linhas.set(linhas);
    } catch (e) {
      this.toast.erro(e);
    }
  }

  /** Mesmo motor da conferência de fatura; o que sobra é procurado nas faturas vizinhas */
  private async casarCartao(c: Cartao, linhas: Linha[]) {
    const porMes = new Map<string, Linha[]>();
    for (const x of linhas) {
      const m = mesFatura(this.dataDe(x), c);
      porMes.set(m, [...(porMes.get(m) ?? []), x]);
    }
    const meses = [...new Set([...porMes.keys()].flatMap((m) => [addMeses(m, -1), m, addMeses(m, 1)]))];
    const [gastos, pags] = await Promise.all([
      q<Gasto[]>(supabase.from('gastos').select('*').eq('cartao_id', c.id).in('fatura_mes', meses)),
      q<Pagamento[]>(supabase.from('pagamentos').select('*').eq('carteira_id', this.s.carteiraId()!).eq('tipo', 'recorrencia').in('mes', meses)),
    ]);
    const usados = new Set<string>();
    const faltam: LinhaBanco[] = [];
    const marcar = (b: LinhaBanco, v: Partial<Linha>) => Object.assign(b as Linha, { ok: false, ...v });

    for (const [mes, l] of porMes) {
      const r = conciliar(l, gastos.filter((g) => g.fatura_mes === mes), fixasNaFatura(mes, c, this.s.recorrenciasPrev(), pags));
      for (const { b, g } of r.ok) marcar(b, { grupo: 'ok', cfp: g });
      for (const { b, g } of r.valor) marcar(b, { grupo: 'conferir', cfp: g });
      for (const { b, f, diferente } of r.fixas) {
        const rec = this.s.recorrencias().find((x) => x.id === f.rec.id)!;
        const mesmoNome = parecido(b.descricao, rec.descricao) || parecido(b.titulo, rec.descricao);
        marcar(b, {
          grupo: diferente || !mesmoNome ? 'conferir' : 'ok',
          cfp: { id: null, descricao: `${rec.descricao} (conta fixa)`, valor: f.valor, data: f.data },
          fixa: { r: rec, mes, diferente: diferente, acao: diferente && mesmoNome, reajuste: false },
        });
      }
      for (const x of [...r.ok, ...r.valor]) usados.add(x.g.id);
      faltam.push(...r.faltam);
    }

    for (const b of faltam) {
      const g = gastos.find((g) => !usados.has(g.id) && Math.abs(g.valor - b.valor) < 0.005
        && (b.parcela != null ? g.parcela === b.parcela : Math.abs(diffDias(b.data, g.data)) <= 3));
      if (!g) continue;
      usados.add(g.id);
      marcar(b, { grupo: 'conferir', cfp: { ...g, nota: `na fatura de ${nomeMes(g.fatura_mes!)}` } });
    }
  }

  /** Débito: mesmo valor no mesmo dia; pagamento de conta fixa vira baixa dela */
  private async casarDebito(linhas: Linha[]) {
    const existentes = await q<Gasto[]>(
      supabase.from('gastos').select('*').eq('carteira_id', this.s.carteiraId()!).eq('forma', DEBITO).in('data', [...new Set(linhas.map((x) => x.data))]),
    );
    for (const x of linhas) {
      const i = existentes.findIndex((e) => e.data === x.data && Math.abs(e.valor - x.valor) < 0.005);
      if (i >= 0) Object.assign(x, { ok: false, grupo: 'ok', cfp: existentes.splice(i, 1)[0] });
    }

    const nome = (t: string) => normalizar(t).replace(/[^a-z0-9 ]/g, ' ').replace(/\s+/g, ' ').trim();
    const contem = (a: string, b: string) => {
      const x = nome(a);
      const y = nome(b);
      return x.length >= 4 && y.length >= 4 && (x.includes(y) || y.includes(x));
    };
    const fixas = this.s.recorrencias().filter((r) => r.tipo === 'conta' && !r.beneficio_id && !r.cartao_id);
    if (!fixas.length) return;
    const mesesDe = (x: Linha) => [inicioMes(x.data), addMeses(inicioMes(x.data), 1)];
    const l = await q<{ ref_id: string; mes: string }[]>(
      supabase.from('pagamentos').select('ref_id, mes').eq('carteira_id', this.s.carteiraId()!).eq('tipo', 'recorrencia').not('pago_em', 'is', null).in('mes', [...new Set(linhas.flatMap(mesesDe))]),
    );
    const pagas = new Set(l.map((p) => `${p.ref_id}|${p.mes}`));
    for (const x of linhas) {
      if (x.parcela || x.valor < 0) continue;
      for (const mes of mesesDe(x)) {
        const r = fixas.find(
          (r) => ativaNoMes(r, mes) && !pagas.has(`${r.id}|${mes}`)
            && (contem(r.descricao, x.descricao) || contem(r.descricao, x.chave)
              || (!r.variavel && Math.abs(r.valor - x.valor) < 0.01 && Math.abs(diffDias(diaNoMes(mes, r.dia), x.data)) <= 5)),
        );
        if (!r) continue;
        pagas.add(`${r.id}|${mes}`);
        Object.assign(x, { ok: false, grupo: 'conferir', fixa: { r, mes, diferente: false, acao: true, reajuste: false } });
        break;
      }
    }
  }

  alterarFixa(i: number, acao: boolean) {
    this.linhas.update((l) => l.map((x, j) => (j === i && x.fixa ? { ...x, fixa: { ...x.fixa, acao } } : x)));
  }

  alterarReajuste(i: number, reajuste: boolean) {
    this.linhas.update((l) => l.map((x, j) => (j === i && x.fixa ? { ...x, fixa: { ...x.fixa, reajuste } } : x)));
  }

  ehFixa(x: Linha, id: string) {
    const r = this.s.recorrencias().find((y) => y.id === id);
    const mes = this.alvo();
    if (!r || !mes) return;
    const fixa = { r, mes, diferente: true, acao: true, reajuste: false };
    const cfp = { id: null, descricao: `${r.descricao} (conta fixa)`, valor: r.valor, data: x.data };
    this.linhas.update((l) => l.map((y) => (y.i === x.i ? { ...y, ok: false, grupo: 'conferir' as const, fixa, cfp } : y)));
  }

  alterar<K extends keyof Linha>(i: number, k: K, v: Linha[K]) {
    this.linhas.update((l) => l.map((x, j) => (j === i ? { ...x, [k]: v } : x)));
  }

  marcar(ok: boolean) {
    this.linhas.update((l) => l.map((x) => (x.grupo === 'novo' ? { ...x, ok } : x)));
  }

  corrigir(x: Linha, v: boolean) {
    this.linhas.update((l) => l.map((y) => (y.i === x.i ? { ...y, corrigir: v, ok: v ? false : y.ok } : y)));
  }

  lancarNovo(x: Linha, v: boolean) {
    this.linhas.update((l) => l.map((y) => (y.i === x.i ? { ...y, ok: v, corrigir: v ? false : y.corrigir, fixa: y.fixa && v ? { ...y.fixa, acao: false } : y.fixa } : y)));
  }

  /** Tudo numa transação (RPC importar_gastos): ou entra a importação inteira ou nada */
  async importar() {
    const c = this.cartao();
    const sel = this.marcadas();
    const acoes = this.acoes();
    const correcoes = this.correcoes();
    if (!sel.length && !acoes.length && !correcoes.length) return;
    this.salvando.set(true);
    const tags = lerTags(this.tags);
    try {
      const itens = sel.map((x) => {
        const parcelar = !!(c && x.parcela && x.parcelas && x.parcela < x.parcelas && x.proximas);
        const desc = x.descricao.trim() || x.titulo;
        return {
          descricao: parcelar || !x.parcela ? desc : `${desc} (${x.parcela}/${x.parcelas})`,
          categoria_id: x.categoria_id,
          valor: x.valor,
          data: this.dataDe(x),
          forma: c ? 'cartao' : DEBITO,
          cartao_id: c?.id ?? null,
          parcelar,
          parcela: x.parcela,
          parcelas: x.parcelas,
          tags,
        };
      });
      if (itens.length) await q(supabase.rpc('importar_gastos', { p_carteira: this.s.carteiraId(), p_itens: itens }));
      for (const x of acoes) {
        const fx = x.fixa!;
        if (c && fx.reajuste) await this.s.reajustar(fx.r, x.valor, fx.mes);
        else if (c) await this.s.pagar('recorrencia', fx.r.id, x.valor, null, fx.mes);
        else await this.s.pagar('recorrencia', fx.r.id, x.valor, x.data, fx.mes);
      }
      for (const x of correcoes) await this.s.atualizarGastos([x.cfp!.id!], { valor: x.valor });
      this.lembrar(sel);
      await this.s.depois('gastos');
      this.toast.ok(`${sel.length} gasto(s) importado(s)${correcoes.length ? `, ${correcoes.length} corrigido(s)` : ''}${acoes.length ? `, ${acoes.length} conta(s) fixa(s) atualizada(s)` : ''}`);
      this.linhas.set([]);
      this.arquivo.set('');
    } catch (e) {
      this.toast.erro(e);
    } finally {
      this.salvando.set(false);
    }
  }

  /** Guarda descrição e categoria escolhidas nas regras da carteira (valem para os dois e no lançamento) */
  private async lembrar(sel: Linha[]) {
    const m = new Map(sel.map((x) => [x.chave, { termo: x.chave, descricao: x.descricao.trim() || x.titulo, categoria_id: x.categoria_id }]));
    await this.gravarRegras([...m.values()]).catch(() => undefined);
  }

  private async gravarRegras(l: { termo: string; descricao: string; categoria_id: string | null }[]) {
    if (!l.length) return;
    await q(supabase.from('regras').upsert(l.map((r) => ({ ...r, carteira_id: this.s.carteiraId() })), { onConflict: 'carteira_id,termo' }));
    await this.s.recarregar('regras');
  }

  private async migrarMemoria() {
    const mem: Memoria = JSON.parse(localStorage.getItem(MEMORIA) ?? 'null');
    if (!mem) return;
    try {
      await this.gravarRegras(Object.entries(mem).map(([termo, v]) => ({ termo, ...v })));
      localStorage.removeItem(MEMORIA);
    } catch {
      // sem a migration 035: segue com a memória antiga até ela existir
    }
  }
}
