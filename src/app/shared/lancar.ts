import { ChangeDetectionStrategy, Component, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { addDias, addMeses, dataNaFatura, diffDias, hoje, inicioFatura, inicioMes, mesFatura } from '../core/datas';
import { inicioFixa, saldoBeneficio, tempoDeTrabalho } from '../core/financas';
import { BrlPipe, MesPipe, moeda, parseValor } from '../core/formato';
import { Entrada, Forma, Gasto } from '../core/models';
import { Chat } from '../core/chat';
import { Recente, Store } from '../core/store';
import { lerComprovante, lerCupom, lerNotificacao, lerTags, lerTexto, regraPara } from '../core/texto';
import { Auth } from '../core/auth';
import { Fila, ItemFila, semRede } from '../core/fila';
import { guardarArquivo } from '../core/arquivos';
import { ePdf, enviarComprovante, linkComprovante, prepararComprovante, removerComprovante } from '../core/comprovante';
import { Icon } from './icon';
import { Sheet } from './sheet';
import { Moeda } from './moeda';
import { Visor } from './visor';
import { Toast } from './toast';

export type Modo = 'gasto' | 'entrada' | 'parcelado';

/** Abre o painel de lançamento rápido de qualquer tela */
@Injectable({ providedIn: 'root' })
export class Lancar {
  private store = inject(Store);
  readonly aberto = signal(false);
  readonly modo = signal<Modo>('gasto');
  readonly gasto = signal<Gasto | null>(null);
  readonly entrada = signal<Entrada | null>(null);
  /** abre com "Repete todo mês" marcado */
  readonly fixa = signal(false);
  /** texto que já abre aplicado no lançamento rápido (compartilhado com o app ou atalho) */
  readonly texto = signal('');
  /** comprovante que já abre anexado (foto ou PDF compartilhado com o app) */
  readonly arquivo = signal<Blob | null>(null);
  /** abre já ouvindo o microfone */
  readonly voz = signal(false);

  /** Gasto falado: abre o painel e começa a ouvir */
  porVoz() {
    this.novo('gasto');
    this.voz.set(true);
  }

  /** Texto compartilhado: notificação do banco ou comprovante vira "valor data loja cartão", senão vai como veio */
  deTexto(t: string, arquivo: Blob | null = null) {
    this.novo('gasto');
    this.arquivo.set(arquivo);
    this.texto.set(t ? (lerNotificacao(t, this.store.cartoes()) ?? lerComprovante(t) ?? t.replace(/\s+/g, ' ').trim()) : '');
  }

  /** Sem modo abre no último tipo lançado */
  novo(modo?: Modo, fixa = false) {
    this.gasto.set(null);
    this.entrada.set(null);
    this.fixa.set(fixa);
    this.modo.set(modo ?? ((localStorage.getItem('cfp.lancar') as Modo) || 'gasto'));
    this.aberto.set(true);
  }

  editarGasto(g: Gasto) {
    this.fixa.set(false);
    this.entrada.set(null);
    this.gasto.set(g);
    this.modo.set('gasto');
    this.aberto.set(true);
  }

  editarEntrada(e: Entrada) {
    this.fixa.set(false);
    this.gasto.set(null);
    this.entrada.set(e);
    this.modo.set('entrada');
    this.aberto.set(true);
  }
}

/** Web Speech API (sem tipos no lib.dom) */
interface Reconhecimento {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void;
  onerror: (e: { error: string }) => void;
  onend: () => void;
  start(): void;
  stop(): void;
}

export const podeFalar = () => !!((globalThis as Record<string, unknown>)['SpeechRecognition'] ?? (globalThis as Record<string, unknown>)['webkitSpeechRecognition']);

interface FormLanc {
  valor: string;
  descricao: string;
  categoria_id: string | null;
  data: string;
  pagamento: string;
  parcelas: number;
  /** compra em andamento: começa nesta parcela */
  parcelaAtual: number;
  /** fatura da parcela atual, escolhida à mão ('' = pela data) */
  fatura: string;
  valorEhTotal: boolean;
  /** vira conta/entrada fixa */
  repete: boolean;
  variavel: boolean;
  anterior: boolean;
  fim: string;
  /** data já passou: marca o primeiro mês como pago/recebido */
  jaPago: boolean;
  /** marcadores separados por espaço ou vírgula */
  tags: string;
  /** acerto entre membros (carteira com divisão) */
  pagoPor: string;
  dividido: boolean;
  /** gasto com valor negativo: abate a fatura ou o mês */
  estorno: boolean;
  /** id do cofrinho que paga o Pix/débito ('' = nenhum) */
  cofrinho: string;
  /** sai do meu dinheiro livre (045) */
  livre: boolean;
}

/** Ganho mensal e horas por semana salvos na calculadora de horas; sem ganho, null */
function ganhoSalvo() {
  try {
    const ganho = parseValor(localStorage.getItem('cfp.ganho') ?? '');
    const horas = +(localStorage.getItem('cfp.horas.semana') ?? 44) || 44;
    return ganho > 0 ? { ganho, horas } : null;
  } catch {
    return null;
  }
}

@Component({
  selector: 'app-lancar',
  imports: [Sheet, FormsModule, BrlPipe, MesPipe, Icon, Visor, Moeda],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './lancar.html',
  styleUrl: './lancar.scss',
})
export class LancarSheet {
  protected l = inject(Lancar);
  protected s = inject(Store);
  private toast = inject(Toast);
  private fila = inject(Fila);
  private chat = inject(Chat);
  private auth = inject(Auth);
  /** formulário do próximo abrir (lançar de novo) */
  private proxima: FormLanc | null = null;

  protected f = signal<FormLanc>(this.vazio());
  protected salvando = signal(false);
  /** "mercado 120 nubank ontem" vira o formulário */
  protected rapido = signal('');
  protected comentario = signal('');
  protected comentarios = computed(() => {
    const id = this.l.gasto()?.id;
    return id ? this.chat.mensagens().filter((m) => m.gasto_id === id) : [];
  });
  /** comprovante novo escolhido (vai junto ao salvar) e pedido de tirar o atual */
  protected arquivo = signal<Blob | null>(null);
  protected tirar = signal(false);
  protected comprovante = computed(() => (this.tirar() ? null : (this.l.gasto()?.comprovante ?? null)));
  protected verUrl = signal<string | null>(null);
  protected hoje = hoje();
  protected ontem = addDias(hoje(), -1);

  protected editando = computed(() => !!(this.l.gasto() || this.l.entrada()));
  protected cats = computed(() => (this.l.modo() === 'entrada' ? this.s.catEntrada() : this.s.catGasto()));
  protected titulo = computed(() => {
    const e = this.editando();
    return { gasto: e ? 'Editar gasto' : 'Novo gasto', entrada: e ? 'Editar entrada' : 'Nova entrada', parcelado: 'Compra parcelada' }[this.l.modo()];
  });

  protected valorParcela = computed(() => {
    const f = this.f();
    const v = parseValor(f.valor);
    return f.valorEhTotal ? v / Math.max(1, f.parcelas) : v;
  });

  protected podeRepetir = computed(() => !this.editando() && this.l.modo() !== 'parcelado');
  protected repete = computed(() => this.podeRepetir() && this.f().repete);
  /** cartão da conta fixa (entrada não tem pagamento) */
  protected cartaoFixa = computed(() => (this.l.modo() === 'gasto' ? this.s.cartoes().find((c) => c.id === this.f().pagamento) : undefined));
  /** fixa no cartão é paga com a fatura */
  protected podeJaPago = computed(() => this.repete() && !this.cartaoFixa() && this.f().data <= this.hoje);
  private fixa = computed(() => inicioFixa(this.f().data, this.cartaoFixa()));
  protected inicioFixa = computed(() => this.fixa().inicio);
  protected diaFixa = computed(() => this.fixa().dia);

  /** Saldo do benefício escolhido no mês da data, devolvendo o próprio gasto na edição; meses depois do carregado ficam sem conta */
  protected saldoBenef = computed(() => {
    const f = this.f();
    if (this.l.modo() !== 'gasto' || this.repete() || !f.pagamento.startsWith('b:')) return null;
    const b = this.s.beneficios().find((x) => x.id === f.pagamento.slice(2));
    const mes = inicioMes(f.data);
    if (!b || mes > this.s.mes()) return null;
    const g = this.l.gasto();
    const gm = g ? inicioMes(g.data) : '';
    const proprio = g?.forma === 'beneficio' && g.beneficio_id === b.id && (b.acumula ? gm <= mes : gm === mes) ? g.valor : 0;
    return { nome: b.nome, saldo: saldoBeneficio(b, this.s.usoBeneficios(), mes, this.s.cobrancasBeneficio()).saldo + proprio };
  });
  /** Pix/débito avulso pode sair de um cofrinho */
  protected podeCofrinho = computed(() => this.l.modo() === 'gasto' && !this.repete() && this.f().pagamento === 'debito' && this.s.cofrinhos().length > 0);
  /** Guardado no cofrinho escolhido, devolvendo o próprio gasto na edição */
  protected guardadoCofrinho = computed(() => {
    const id = this.f().cofrinho;
    if (!id) return null;
    const g = this.l.gasto();
    return (this.s.guardadoPorCofrinho().get(id) ?? 0) + (g?.cofrinho_id === id && g.forma === 'debito' ? g.valor : 0);
  });
  protected parseValor = parseValor;

  /** Do meu dinheiro livre: gasto avulso meu, com valor combinado no mês (ou edição de um que já é livre) */
  protected podeLivre = computed(() => {
    const g = this.l.gasto();
    if (this.l.modo() !== 'gasto' || this.repete() || (g && g.criado_por !== this.s.eu())) return false;
    return !!this.s.meuLivre() || !!g?.livre;
  });
  /** quanto resta do livre, devolvendo o próprio gasto na edição */
  protected restaLivre = computed(() => {
    const m = this.s.meuLivre();
    if (!m) return null;
    const g = this.l.gasto();
    return m.resta + (g?.livre && this.s.gastosMes().some((x) => x.id === g.id) ? g.valor : 0);
  });

  /** ganho lido ao abrir o painel (salvo pela calculadora de horas) */
  private ganho = signal<{ ganho: number; horas: number } | null>(null);
  /** Quanto tempo de trabalho o gasto custa */
  protected custoHoras = computed(() => {
    const g = this.ganho();
    return g && this.l.modo() !== 'entrada' ? tempoDeTrabalho(parseValor(this.f().valor), g.ganho, g.horas) : null;
  });

  /** viagem ativa com moeda: digita no valor de lá e converte com cotação + IOF */
  protected estrangeiro = signal('');
  protected cambio = computed(() => {
    const v = this.s.viagemAtiva();
    return v?.moeda && v.cotacao && this.l.modo() !== 'entrada' && !this.editando() ? v : null;
  });
  converter(t: string) {
    this.estrangeiro.set(t);
    const v = this.cambio();
    const x = parseValor(t);
    if (v && x > 0) this.set('valor', (Math.round(x * v.cotacao! * (1 + v.iof / 100) * 100) / 100).toFixed(2).replace('.', ','));
  }

  private faturaDaData = computed(() => {
    const f = this.f();
    const c = this.s.cartoes().find((x) => x.id === f.pagamento);
    return c ? mesFatura(f.data, c) : null;
  });
  /** Fatura em que a compra (ou a parcela atual) vai cair */
  protected fatura = computed(() => {
    const auto = this.faturaDaData();
    return auto && this.l.modo() === 'parcelado' ? this.f().fatura || auto : auto;
  });
  /** o Nubank data a parcela no fim do mês anterior: por isso a fatura pode ser escolhida */
  protected faturas = computed(() => {
    const auto = this.faturaDaData();
    return auto ? [-2, -1, 0, 1].map((n) => addMeses(auto, n)) : [];
  });

  /** limite livre do cartão escolhido (só cartão com limite) e se a compra cai logo após o fechamento */
  protected livre = signal<number | null>(null);
  private pagamentoSel = computed(() => this.f().pagamento);
  protected melhorDia = computed(() => {
    const c = this.s.cartoes().find((x) => x.id === this.f().pagamento);
    if (!c) return false;
    const data = this.f().data;
    return diffDias(inicioFatura(mesFatura(data, c), c), data) <= 2;
  });

  constructor() {
    effect(() => {
      const c = this.l.aberto() && this.l.modo() !== 'entrada' ? this.s.cartoes().find((x) => x.id === this.pagamentoSel()) : undefined;
      this.livre.set(null);
      if (!c?.limite) return;
      const g = untracked(() => this.l.gasto());
      const proprio = g?.cartao_id === c.id ? g.valor : 0;
      this.s.limiteUsado(c.id).then((u) => untracked(this.pagamentoSel) === c.id && this.livre.set(c.limite! - u + proprio), () => undefined);
    });
    effect(() => {
      if (!this.l.aberto()) return this.rec?.stop();
      const g = this.l.gasto();
      const e = this.l.entrada();
      this.l.modo();
      untracked(() => {
        this.f.set(g ? this.deGasto(g) : e ? this.deEntrada(e) : (this.proxima ?? this.vazio()));
        this.ganho.set(ganhoSalvo());
        this.proxima = null;
        this.estrangeiro.set('');
        const compartilhado = this.l.arquivo();
        this.arquivo.set(compartilhado);
        this.l.arquivo.set(null);
        if (compartilhado && /^image\/|^application\/pdf$/.test(compartilhado.type) && !this.l.texto()) this.lerFoto(compartilhado);
        this.tirar.set(false);
        const t = this.l.texto();
        if (t) {
          this.l.texto.set('');
          this.rapido.set(t);
          this.aplicarTexto();
        }
        if (this.l.voz()) {
          this.l.voz.set(false);
          if (this.podeFalar && !this.rec) this.falar();
        }
      });
    });
  }

  private pagamentoPadrao() {
    return this.s.cartaoPadrao()?.id ?? 'debito';
  }

  private vazio(): FormLanc {
    return {
      valor: '', descricao: '', categoria_id: null, data: hoje(), pagamento: this.pagamentoPadrao(), parcelas: 2, parcelaAtual: 1, fatura: '', valorEhTotal: true,
      repete: this.l.fixa(), variavel: false, anterior: false, fim: '', jaPago: true, tags: this.l.modo() !== 'entrada' ? (this.s.viagemAtiva()?.tag ?? '') : '',
      pagoPor: this.auth.user()?.id ?? '', dividido: true, estorno: false, cofrinho: '', livre: false,
    };
  }

  private deGasto(g: Gasto): FormLanc {
    const pagamento = g.forma === 'cartao' ? g.cartao_id! : g.forma === 'beneficio' ? `b:${g.beneficio_id}` : 'debito';
    return { ...this.vazio(), valor: String(Math.abs(g.valor)).replace('.', ','), descricao: g.descricao, categoria_id: g.categoria_id, data: g.data, pagamento, tags: (g.tags ?? []).join(' '),
      pagoPor: g.pago_por ?? g.criado_por ?? '', dividido: g.dividido ?? true, estorno: g.valor < 0, cofrinho: g.cofrinho_id ?? '', livre: !!g.livre };
  }

  private deEntrada(e: Entrada): FormLanc {
    return { ...this.vazio(), valor: String(e.valor).replace('.', ','), descricao: e.descricao, categoria_id: e.categoria_id, data: e.data };
  }

  set<K extends keyof FormLanc>(k: K, v: FormLanc[K]) {
    // outra data ou cartão: a fatura volta a ser a da data
    this.f.update((f) => ({ ...f, ...(k === 'data' || k === 'pagamento' ? { fatura: '' } : {}), [k]: v }));
  }

  private recente(desc: string) {
    const d = desc.trim().toLowerCase();
    return d ? this.s.recentes().find((x) => x.descricao.trim().toLowerCase() === d) : undefined;
  }

  /** Pagamento usado da última vez, se o cartão ou benefício ainda está ativo (parcelado: só cartão ou débito) */
  private pagamentoDe(r: Recente) {
    if (r.forma === 'cartao') return this.s.cartoesAtivos().some((c) => c.id === r.cartao_id) ? r.cartao_id : null;
    if (r.forma === 'beneficio') return this.l.modo() === 'gasto' && this.s.beneficiosAtivos().some((b) => b.id === r.beneficio_id) ? `b:${r.beneficio_id}` : null;
    return 'debito';
  }

  /** Descrição já usada: repete a categoria e, em lançamento novo, o pagamento da última vez */
  sugerir(desc: string) {
    this.set('descricao', desc);
    if (this.l.modo() === 'entrada') return;
    const r = this.recente(desc);
    if (!r) {
      const regra = regraPara(desc, this.s.regras());
      if (regra?.categoria_id && !this.f().categoria_id) this.set('categoria_id', regra.categoria_id);
      return;
    }
    if (r.categoria_id) this.set('categoria_id', r.categoria_id);
    const pg = this.editando() ? null : this.pagamentoDe(r);
    if (pg) this.set('pagamento', pg);
  }

  protected podeFalar = podeFalar();
  protected ouvindo = signal(false);
  /** o que já foi entendido enquanto fala */
  protected fala = signal('');
  private rec: Reconhecimento | null = null;
  /** exemplo com o cartão da pessoa */
  protected exemplo = computed(() => {
    if (this.l.modo() === 'entrada') return '“recebi 3500 de salário dia 5”';
    const c = this.s.cartaoPadrao() ?? this.s.cartoesAtivos()[0];
    return this.l.modo() === 'parcelado' ? `“tv 2 mil em 10 vezes no ${c?.nome ?? 'cartão'}”` : `“gastei 50 no mercado ${c ? 'no ' + c.nome : 'no pix'}”`;
  });

  private ctxTexto() {
    return { cartoes: this.s.cartoes(), beneficios: this.s.beneficios(), categorias: this.s.categorias(), hoje: hoje() };
  }

  /** Fala em qualquer ordem ("no nubank 120 de mercado ontem") e aplica como o texto rápido; entre as versões ouvidas fica a mais completa */
  falar() {
    if (this.rec) return this.rec.stop();
    const g = globalThis as unknown as Record<string, new () => Reconhecimento>;
    const r = new (g['SpeechRecognition'] ?? g['webkitSpeechRecognition'])();
    r.lang = 'pt-BR';
    r.interimResults = true;
    r.maxAlternatives = 4;
    r.onresult = (e) => {
      const res = Array.from(e.results);
      this.fala.set(res.map((x) => x[0].transcript).join(' ').trim());
      if (!res.every((x) => x.isFinal)) return;
      const ctx = this.ctxTexto();
      const nota = (t: string) => {
        const x = lerTexto(t, ctx);
        return (x.valor != null ? 4 : 0) + (x.pagamento ? 2 : 0) + (x.descricao ? 1 : 0) + (x.categoria_id ? 1 : 0);
      };
      const ultimo = res[res.length - 1];
      const antes = res.slice(0, -1).map((x) => x[0].transcript).join(' ');
      const opcoes = Array.from(ultimo, (a) => `${antes} ${a.transcript}`.trim());
      const melhor = opcoes.reduce((m, t) => (nota(t) > nota(m) ? t : m), opcoes[0]);
      this.rapido.set(melhor);
      this.aplicarTexto();
      this.toast.ok(`Entendi “${melhor}”: confira antes de salvar`);
    };
    r.onerror = (e) =>
      e.error === 'not-allowed' ? this.toast.erro('Libere o microfone para o app nas permissões do navegador')
      : e.error !== 'no-speech' && e.error !== 'aborted' && this.toast.erro('Não consegui ouvir: ' + e.error);
    r.onend = () => {
      this.ouvindo.set(false);
      this.fala.set('');
      this.rec = null;
    };
    this.rec = r;
    this.ouvindo.set(true);
    navigator.vibrate?.(15);
    try {
      r.start();
    } catch {
      r.onend();
    }
  }

  /** Notificação do banco copiada: lê da área de transferência e preenche */
  protected podeColar = !!navigator.clipboard?.readText;
  async colar() {
    try {
      const t = (await navigator.clipboard.readText()).trim();
      if (!t) return this.toast.erro('Nada copiado. Copie a notificação do banco e toque de novo.');
      const n = lerNotificacao(t, this.s.cartoes()) ?? lerComprovante(t);
      this.rapido.set(n ?? t.replace(/\s+/g, ' '));
      this.aplicarTexto();
      if (n) this.toast.ok('Lido da notificação: confira antes de salvar');
    } catch {
      this.toast.erro('Sem acesso à área de transferência. Cole no campo acima.');
    }
  }

  /** Só o valor no texto rápido vai direto para o campo, sem precisar de Preencher */
  protected soValor = (t: string) => /^\s*\d[\d.]*(,\d{0,2})?\s*$/.test(t);
  digitar(t: string) {
    this.rapido.set(t);
    if (this.soValor(t)) this.set('valor', t.trim());
  }

  /** Preenche o formulário a partir do texto livre; parcelas (10x) passam para Parcelado */
  aplicarTexto() {
    const t = lerTexto(lerNotificacao(this.rapido(), this.s.cartoes()) ?? this.rapido(), this.ctxTexto());
    const a = this.f();
    const modo = t.parcelas && this.l.modo() === 'gasto' ? 'parcelado' : this.l.modo();
    if (modo === 'entrada') t.categoria_id = null;
    const f: FormLanc = {
      ...a,
      valor: t.valor != null ? (Number.isInteger(t.valor) ? String(t.valor) : t.valor.toFixed(2).replace('.', ',')) : a.valor,
      descricao: t.descricao || a.descricao,
      data: t.data ?? a.data,
      pagamento: t.pagamento ?? a.pagamento,
      categoria_id: t.categoria_id ?? a.categoria_id,
      parcelas: t.parcelas ?? a.parcelas,
      tags: t.tags.length ? t.tags.join(' ') : a.tags,
    };
    const r = modo === 'entrada' ? undefined : this.recente(f.descricao);
    if (r && !t.categoria_id && r.categoria_id) f.categoria_id = r.categoria_id;
    if (r && !t.pagamento) f.pagamento = this.pagamentoDe(r) ?? f.pagamento;
    this.rapido.set('');
    if (modo === this.l.modo()) return this.f.set(f);
    this.proxima = f;
    this.l.modo.set(modo);
  }

  async escolher(ev: Event) {
    const input = ev.target as HTMLInputElement;
    const arq = input.files?.[0];
    input.value = '';
    if (!arq) return;
    try {
      this.arquivo.set(await prepararComprovante(arq));
    } catch (e) {
      this.toast.erro(e);
    }
  }

  /** progresso da leitura da foto (null = parado) */
  protected lendo = signal<number | null>(null);

  /** Lê valor, data e loja da foto ou PDF e aplica como o texto rápido; o que já foi digitado só muda no que veio do arquivo */
  async lerFoto(arq: Blob) {
    this.lendo.set(0);
    const onde = arq.type === 'application/pdf' ? 'do PDF' : 'da foto';
    try {
      const { lerImagem, lerPdf } = await import('../core/ocr');
      const prog = (p: number) => this.lendo.set(Math.round(p * 100));
      const t = lerCupom(await (arq.type === 'application/pdf' ? lerPdf(arq, prog) : lerImagem(arq, prog)));
      if (!t) return this.toast.erro(`Não achei o valor ${onde}. Preencha à mão.`);
      this.rapido.set(t);
      this.aplicarTexto();
      this.toast.ok(`Lido ${onde}: confira antes de salvar`);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      this.toast.erro(navigator.onLine ? `Não deu para ler ${onde}: ${msg}` : `Sem internet e a leitura ainda não foi baixada neste aparelho. Tente quando estiver online.`);
    } finally {
      this.lendo.set(null);
    }
  }

  async verComprovante(caminho: string) {
    try {
      const url = await linkComprovante(caminho);
      if (ePdf(caminho)) window.open(url, '_blank');
      else this.verUrl.set(url);
    } catch (e) {
      this.toast.erro(e);
    }
  }

  /** Na edição: sobe o novo (apagando o antigo se mudou de tipo) ou tira o atual */
  private async comprovanteEdicao(id: string) {
    const antigo = this.l.gasto()?.comprovante;
    const arq = this.arquivo();
    if (arq) {
      const caminho = await enviarComprovante(this.s.carteiraId()!, id, arq);
      if (antigo && antigo !== caminho) await removerComprovante(antigo);
      return { comprovante: caminho };
    }
    if (this.tirar() && antigo) {
      await removerComprovante(antigo);
      return { comprovante: null };
    }
    return {};
  }

  /** Gasto novo já gravado: sobe o arquivo; falha aqui não desfaz o gasto */
  private async comprovanteNovo(id: string, arq: Blob) {
    try {
      await this.s.salvar('gastos', { id, comprovante: await enviarComprovante(this.s.carteiraId()!, id, arq) });
    } catch (e) {
      this.toast.erro('Gasto salvo, mas o comprovante não subiu: ' + (e instanceof Error ? e.message : e));
    }
  }

  async comentar() {
    const g = this.l.gasto();
    const t = this.comentario().trim();
    if (!g || !t) return;
    try {
      await this.chat.enviar(t, g.id);
      this.comentario.set('');
    } catch (e) {
      this.toast.erro(e);
    }
  }

  /** Lançamento novo como item da fila (vai direto ou fica no aparelho sem internet) */
  private novoItem(f: FormLanc, valor: number): ItemFila {
    const modo = this.l.modo();
    const descricao = f.descricao.trim();
    if (this.repete()) {
      const entrada = modo === 'entrada';
      const cartao = this.cartaoFixa();
      const benef = !entrada && f.pagamento.startsWith('b:') ? f.pagamento.slice(2) : null;
      const inicio = this.inicioFixa();
      return {
        tipo: 'fixa',
        dados: {
          id: crypto.randomUUID(), tipo: entrada ? 'entrada' : 'conta', descricao, categoria_id: f.categoria_id, valor, dia: this.diaFixa(),
          inicio, fim: f.fim ? `${f.fim}-01` : null, ativo: true, cartao_id: cartao?.id ?? null,
          variavel: f.variavel, paga_mes_anterior: !entrada && !cartao && !benef && f.anterior, beneficio_id: benef,
        },
        pago: this.podeJaPago() && f.jaPago ? { mes: inicio, valor, pago_em: f.data } : null,
      };
    }
    if (modo === 'entrada')
      return { tipo: 'inserir', tabela: 'entradas', dados: { id: crypto.randomUUID(), descricao, categoria_id: f.categoria_id, valor, data: f.data } };
    if (modo === 'parcelado') {
      const cartao = f.pagamento === 'debito' || f.pagamento.startsWith('b:') ? null : f.pagamento;
      // valor total: a última parcela leva a sobra dos centavos (100 em 3x = 33,33 + 33,33 + 33,34)
      const parcela = Math.round(this.valorParcela() * 100) / 100;
      const ultima = f.valorEhTotal ? Math.round((valor - parcela * (f.parcelas - 1)) * 100) / 100 : null;
      const tags = lerTags(f.tags);
      const c = this.s.cartoes().find((x) => x.id === cartao);
      const data = c && f.fatura ? dataNaFatura(f.data, f.fatura, c) : f.data;
      return {
        tipo: 'parcelamento',
        params: {
          p_descricao: descricao, p_categoria: f.categoria_id, p_cartao: cartao, p_valor_parcela: parcela, p_num: f.parcelas, p_primeira: data, p_valor_ultima: ultima,
          ...(f.parcelaAtual > 1 ? { p_ini: f.parcelaAtual } : {}),
          // p_tags só com marcador: banco sem a migration 024 segue aceitando
          ...(tags.length ? { p_tags: tags } : {}),
        },
      };
    }
    return { tipo: 'inserir', tabela: 'gastos', dados: { id: crypto.randomUUID(), ...this.dadosGasto(f, valor) } };
  }

  private dadosGasto(f: FormLanc, valor: number) {
    const forma: Forma = f.pagamento === 'debito' ? 'debito' : f.pagamento.startsWith('b:') ? 'beneficio' : 'cartao';
    const tags = lerTags(f.tags);
    return {
      descricao: f.descricao.trim(), categoria_id: f.categoria_id, valor: f.estorno && this.l.modo() === 'gasto' ? -valor : valor, data: f.data, forma,
      cartao_id: forma === 'cartao' ? f.pagamento : null,
      beneficio_id: forma === 'beneficio' ? f.pagamento.slice(2) : null,
      // só manda a coluna quando há marcador: banco sem a migration 020 segue aceitando o lançamento
      ...(tags.length || this.l.gasto()?.tags?.length ? { tags } : {}),
      ...(this.s.divisao() ? { pago_por: f.pagoPor || null, dividido: f.dividido } : {}),
      // idem: só com cofrinho (044)
      ...(f.cofrinho || this.l.gasto()?.cofrinho_id ? { cofrinho_id: forma === 'debito' && f.cofrinho ? f.cofrinho : null } : {}),
      // livre só vai quando marcado ou ao desmarcar um que era (045); livre não entra no acerto
      ...(f.livre && this.podeLivre() ? { livre: true, dividido: false } : this.l.gasto()?.livre ? { livre: false } : {}),
    };
  }

  async salvar(continuar = false) {
    // texto rápido não aplicado entra antes de salvar; se virou parcelado, mostra o formulário novo
    if (this.soValor(this.rapido())) this.rapido.set('');
    else if (this.rapido().trim()) {
      const modo = this.l.modo();
      this.aplicarTexto();
      if (this.l.modo() !== modo) return;
    }
    const f = this.f();
    const valor = parseValor(f.valor);
    if (!valor || valor <= 0) return this.toast.erro('Informe o valor');
    if (!f.descricao.trim()) return this.toast.erro('Informe a descrição');
    const sb = this.saldoBenef();
    if (sb && !f.estorno && valor > sb.saldo + 0.005) return this.toast.erro(`Saldo do ${sb.nome} insuficiente: resta ${moeda(Math.max(0, sb.saldo))}`);
    const modo = this.l.modo();
    if (modo === 'parcelado' && !(f.parcelaAtual >= 1 && f.parcelaAtual <= f.parcelas)) return this.toast.erro(`Parcela atual: de 1 a ${f.parcelas}`);
    const item = this.editando() ? null : this.novoItem(f, valor);
    this.salvando.set(true);
    try {
      if (!item) {
        const e = this.l.entrada();
        if (e) await this.s.salvar('entradas', { id: e.id, descricao: f.descricao.trim(), categoria_id: f.categoria_id, valor, data: f.data });
        else {
          const id = this.l.gasto()!.id;
          await this.s.salvar('gastos', { id, ...this.dadosGasto(f, valor), ...(await this.comprovanteEdicao(id)) });
        }
        this.toast.ok('Salvo');
      } else if (!navigator.onLine) {
        return void (await this.offline(item, continuar, f));
      } else {
        try {
          await this.fila.executar(item);
        } catch (e) {
          if (!semRede(e)) throw e;
          return void (await this.offline(item, continuar, f));
        }
        const arq = this.arquivo();
        if (arq && item.tipo === 'inserir' && item.tabela === 'gastos') await this.comprovanteNovo(item.dados['id'] as string, arq);
        this.toast.ok(
          item.tipo === 'fixa' ? (modo === 'entrada' ? 'Entrada fixa criada' : 'Conta fixa criada')
          : item.tipo === 'parcelamento' ? `${f.parcelas - f.parcelaAtual + 1}x de ${moeda(this.valorParcela())} lançadas` : 'Salvo',
        );
      }
      this.depois(continuar, f);
    } catch (e) {
      this.toast.erro(e);
    } finally {
      this.salvando.set(false);
    }
  }

  private async offline(item: ItemFila, continuar: boolean, f: FormLanc) {
    const arq = this.arquivo();
    let perdeu = false;
    if (arq && item.tipo === 'inserir' && item.tabela === 'gastos') {
      try {
        await guardarArquivo(item.dados['id'] as string, arq);
        item.comprovante = true;
      } catch {
        perdeu = true;
      }
    }
    this.fila.guardar(item);
    this.toast.ok(`Sem internet: guardado no aparelho, envia quando a conexão voltar${perdeu ? ' (o comprovante não coube no aparelho)' : ''}`);
    this.depois(continuar, f);
  }

  private depois(continuar: boolean, f: FormLanc) {
    if (!this.editando()) localStorage.setItem('cfp.lancar', this.l.modo());
    this.arquivo.set(null);
    if (continuar) this.f.set({ ...this.vazio(), data: f.data, pagamento: f.pagamento, repete: f.repete, tags: f.tags });
    else this.l.aberto.set(false);
  }

  /** Abre um lançamento novo igual ao que está sendo editado, com a data de hoje */
  lancarDeNovo() {
    this.proxima = { ...this.f(), data: hoje() };
    this.l.gasto.set(null);
    this.l.entrada.set(null);
  }

  excluir(todas = false) {
    const g = this.l.gasto();
    const e = this.l.entrada();
    if (g && todas && g.parcelamento_id) this.s.excluirAdiado('parcelamentos', g.parcelamento_id, 'Parcelas excluídas');
    else if (g) this.s.excluirAdiado('gastos', g.id, 'Gasto excluído');
    else if (e) this.s.excluirAdiado('entradas', e.id, 'Entrada excluída');
    this.l.aberto.set(false);
  }
}
