import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { filter, map } from 'rxjs';
import { Push } from '../core/push';
import { Icon } from './icon';

/** Faixa para quem está sem inscrição push neste aparelho: leva ao checkbox em Configurações */
@Component({
  selector: 'app-convite-push',
  imports: [Icon, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (push.semInscricao() && !push.ativo() && !url().startsWith('/config')) {
      <div class="faixa" role="status">
        <app-icon name="notifications_active" [size]="22" />
        <span><b>Ative os avisos</b><small>Contas vencendo e lembretes, mesmo com o app fechado</small></span>
        <a class="btn sm" routerLink="/config" [queryParams]="{ abrir: 'avisos' }">Ativar</a>
        <button type="button" class="x" (click)="push.semInscricao.set(false)" aria-label="Agora não"><app-icon name="close" [size]="18" /></button>
      </div>
    }
  `,
  styles: `
    .faixa { display: flex; align-items: center; gap: 10px; margin: 10px 12px 0; padding: 10px 8px 10px 14px; border-radius: 14px; background: var(--primary-soft); color: var(--ink); }
    span { flex: 1; display: flex; flex-direction: column; line-height: 1.25; }
    b { font-size: 0.9rem; }
    small { font-size: 0.78rem; color: var(--ink-2); }
    .x { display: grid; place-items: center; width: 30px; height: 30px; border: 0; border-radius: 8px; background: none; color: var(--ink-3); cursor: pointer; }
  `,
})
export class ConvitePush {
  protected push = inject(Push);
  private router = inject(Router);
  protected url = toSignal(this.router.events.pipe(filter((e) => e instanceof NavigationEnd), map((e) => e.urlAfterRedirects)), {
    initialValue: this.router.url,
  });
}
