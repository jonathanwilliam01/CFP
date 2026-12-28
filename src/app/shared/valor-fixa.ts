import { ChangeDetectionStrategy, Component, effect, inject, model, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { BrlPipe, MesPipe, parseValor } from '../core/formato';
import { Recorrencia } from '../core/models';
import { Store } from '../core/store';
import { q, supabase } from '../core/supabase';
import { Moeda } from './moeda';
import { Sheet } from './sheet';
import { Toast } from './toast';

export interface AlvoFixa {
  rec: Recorrencia;
  mes: string;
  valor: number;
  informado: boolean;
}

/** Valor de uma conta fixa só em um mês (mercado diferente, preço diferente): o cadastro não muda */
@Component({
  selector: 'app-valor-fixa',
  imports: [FormsModule, BrlPipe, MesPipe, Moeda, Sheet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <app-sheet [open]="!!alvo()" (openChange)="alvo.set(null)" [titulo]="alvo()?.rec?.descricao ?? ''">
      @if (alvo(); as a) {
        <form class="form" (ngSubmit)="salvar()">
          <label class="field"><span>Valor em {{ a.mes | mes }}</span><input name="v" moeda inputmode="numeric" [(ngModel)]="valor" /></label>
          <p class="small muted">Vale só para este mês. Os outros continuam com {{ a.rec.valor | brl }}.</p>
          <button class="btn block" type="submit" [disabled]="ocupado()">Salvar</button>
          @if (a.informado) {
            <button class="btn ghost block" type="button" [disabled]="ocupado()" (click)="voltar()">Voltar ao valor previsto</button>
          }
        </form>
      }
    </app-sheet>
  `,
})
export class ValorFixa {
  private s = inject(Store);
  private toast = inject(Toast);

  readonly alvo = model<AlvoFixa | null>(null);
  readonly salvo = output();
  protected ocupado = signal(false);
  protected valor = '';

  private preencher = effect(() => {
    const a = this.alvo();
    if (a) this.valor = a.valor.toFixed(2).replace('.', ',');
  });

  salvar() {
    const a = this.alvo()!;
    const v = parseValor(this.valor);
    if (!(v > 0)) return this.toast.erro('Informe o valor');
    return this.rodar(() => this.s.pagar('recorrencia', a.rec.id, v, null, a.mes), 'Valor do mês salvo');
  }

  voltar() {
    const a = this.alvo()!;
    return this.rodar(async () => {
      await q(supabase.from('pagamentos').delete().match({ tipo: 'recorrencia', ref_id: a.rec.id, mes: a.mes }));
      await this.s.depois('pagamentos');
    }, 'Voltou ao valor previsto');
  }

  private async rodar(f: () => Promise<unknown>, ok: string) {
    this.ocupado.set(true);
    try {
      await f();
      this.alvo.set(null);
      this.salvo.emit();
      this.toast.ok(ok);
    } catch (e) {
      this.toast.erro(e);
    } finally {
      this.ocupado.set(false);
    }
  }
}
