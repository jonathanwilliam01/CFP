import { Pipe, PipeTransform, signal } from '@angular/core';
import { nomeMes, rotuloDia } from './datas';
import { parseValor } from './valor';
export { parseValor };

const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

export const moeda = (v: number | null | undefined) => brl.format(v ?? 0);

/** Termo de busca como valor ("49,90", "R$ 50", "1.200"): com centavos bate exato, sem centavos bate pelos reais */
export function bateValor(valor: number, termo: string) {
  const t = termo.replace(/r\$\s*/i, '').trim();
  const v = /^[\d.,]+$/.test(t) ? parseValor(t) : 0;
  if (!v) return false;
  const a = Math.abs(valor);
  return /[.,]\d{1,2}$/.test(t) ? Math.abs(a - v) < 0.005 : Math.trunc(a) === Math.trunc(v);
}

export const soma = <T>(l: T[], f: (x: T) => number) => l.reduce((a, x) => a + f(x), 0);

/** Baixa CSV com `;` e BOM (abre certo no Excel); campos já escapados com `csvTexto` quando texto */
export function baixarCsv(nome: string, cabecalho: string, linhas: string[]) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\ufeff' + [cabecalho, ...linhas].join('\n')], { type: 'text/csv;charset=utf-8' }));
  a.download = nome;
  a.click();
  URL.revokeObjectURL(a.href);
}

/** Texto entre aspas; = + - @ no início viram texto, não fórmula, no Excel */
export const csvTexto = (v: string) => `"${(/^[=+\-@\t\r]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"`;
export const csvValor = (v: number) => v.toFixed(2).replace('.', ',');
export const csvData = (d: string) => d.split('-').reverse().join('/');

export const pct = (v: number, total: number) => (total > 0 ? Math.round((v / total) * 100) : 0);

/** Valores escondidos na tela (R$ •••), escolha do aparelho */
export const privado = signal(globalThis.localStorage?.getItem('cfp.privado') === '1');

export function alternarPrivado() {
  privado.update((v) => !v);
  localStorage.setItem('cfp.privado', privado() ? '1' : '0');
}

// impuro: troca na hora quando esconde/mostra os valores
@Pipe({ name: 'brl', pure: false })
export class BrlPipe implements PipeTransform {
  transform(v: number | null | undefined) {
    return privado() ? 'R$ •••' : moeda(v);
  }
}

/** Valores já montados em texto (avisos, dicas): esconde no modo privado */
@Pipe({ name: 'priv', pure: false })
export class PrivPipe implements PipeTransform {
  transform(t: string) {
    return privado() ? t.replace(/-?R\$\s?[\d.,]*\d/g, 'R$ •••') : t;
  }
}

@Pipe({ name: 'mes' })
export class MesPipe implements PipeTransform {
  transform(v: string, curto = false) {
    return nomeMes(v, curto);
  }
}

@Pipe({ name: 'dia' })
export class DiaPipe implements PipeTransform {
  transform(v: string) {
    return rotuloDia(v);
  }
}

/** "▲ 46%"; salto grande (base quase zero) vira diferença em reais */
export function variacao(atual: number, antes: number) {
  const p = Math.round((atual / antes - 1) * 100);
  if (Math.abs(p) > 300) return `${atual > antes ? '+' : '−'}${moeda(Math.abs(atual - antes))}`;
  return `${p > 0 ? '▲' : '▼'} ${Math.abs(p)}%`;
}

/** Cor do texto sobre um fundo na cor do cartão */
export function textoSobre(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 170 ? '#141b2b' : '#fff';
}
