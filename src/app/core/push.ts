import { Injectable, inject, signal } from '@angular/core';
import { SwPush } from '@angular/service-worker';
import { firstValueFrom } from 'rxjs';
import { environment } from '../../environments/environment';
import { q, supabase } from './supabase';

const DESLIGADO = 'cfp.push.off';

/** Web Push pela Edge Function push: chat e contas vencendo mesmo com o app fechado */
@Injectable({ providedIn: 'root' })
export class Push {
  private sw = inject(SwPush);
  /** service worker ativo (só no build de produção) e chave VAPID configurada */
  readonly disponivel = this.sw.isEnabled && !!environment.vapidPublicKey;
  readonly ativo = signal(false);
  /** aparelho sem inscrição depois de sincronizar: o app convida a ativar */
  readonly semInscricao = signal(false);

  constructor() {
    if (this.sw.isEnabled) this.sw.subscription.subscribe((s) => this.ativo.set(!!s));
  }

  /** Ao abrir o app: com a permissão dada, inscreve o aparelho (ou regrava a linha que sumiu), salvo se desligado aqui */
  async sincronizar() {
    // sem PushManager (iPhone fora do app instalado) não há o que ativar
    if (!this.disponivel || !('PushManager' in window) || localStorage.getItem(DESLIGADO)) return;
    if (globalThis.Notification?.permission === 'granted') await this.inscrever().catch((e) => console.error('push', e));
    this.semInscricao.set(!(await firstValueFrom(this.sw.subscription)));
  }

  async ativar() {
    localStorage.removeItem(DESLIGADO);
    await this.inscrever();
  }

  /** porEscolha: o usuário desmarcou; sair da conta não impede a inscrição automática depois */
  async desativar(porEscolha = false) {
    if (porEscolha) localStorage.setItem(DESLIGADO, '1');
    if (!this.sw.isEnabled) return;
    const s = await firstValueFrom(this.sw.subscription);
    if (!s) return;
    await q(supabase.from('push_inscricoes').delete().eq('endpoint', s.endpoint));
    await this.sw.unsubscribe();
  }

  private async inscrever() {
    const antiga = await firstValueFrom(this.sw.subscription);
    if (antiga) {
      // sem a linha, o servidor a descartou (endereço morto) ou é de outra conta: reaproveitar não entrega
      const { data, error } = await supabase.from('push_inscricoes').select('endpoint').eq('endpoint', antiga.endpoint).maybeSingle();
      if (!error && !data) await this.sw.unsubscribe();
    }
    const s = await this.sw.requestSubscription({ serverPublicKey: environment.vapidPublicKey });
    const { keys } = s.toJSON();
    await q(supabase.from('push_inscricoes').upsert({ endpoint: s.endpoint, p256dh: keys!['p256dh'], auth: keys!['auth'] }));
  }
}
