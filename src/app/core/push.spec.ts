import { TestBed } from '@angular/core/testing';
import { SwPush } from '@angular/service-worker';
import { BehaviorSubject } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../environments/environment';
import { Push } from './push';
import { supabase } from './supabase';

describe('Push.sincronizar', () => {
  const sw = {
    isEnabled: true,
    subscription: new BehaviorSubject<{ endpoint: string } | null>(null),
    requestSubscription: vi.fn(async () => ({ endpoint: 'e', toJSON: () => ({ keys: { p256dh: 'p', auth: 'a' } }) })),
    unsubscribe: vi.fn(async () => undefined),
  };
  const upsert = vi.fn(async () => ({ error: null }));
  const linha = vi.fn(async (): Promise<{ data: object | null; error: null }> => ({ data: {}, error: null }));
  const chave = environment.vapidPublicKey;
  let push: Push;

  beforeEach(() => {
    localStorage.clear();
    vi.clearAllMocks();
    sw.subscription.next(null);
    environment.vapidPublicKey = 'chave';
    vi.stubGlobal('Notification', { permission: 'granted' });
    vi.stubGlobal('PushManager', class {});
    vi.spyOn(supabase, 'from').mockReturnValue({ upsert, select: () => ({ eq: () => ({ maybeSingle: linha }) }) } as never);
    TestBed.configureTestingModule({ providers: [{ provide: SwPush, useValue: sw }] });
    push = TestBed.inject(Push);
  });

  afterEach(() => {
    environment.vapidPublicKey = chave;
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it('com permissão dada, grava a inscrição', async () => {
    await push.sincronizar();
    expect(upsert).toHaveBeenCalledWith({ endpoint: 'e', p256dh: 'p', auth: 'a' });
  });

  it('desligado pelo usuário, não inscreve até ligar de novo', async () => {
    await push.desativar(true);
    await push.sincronizar();
    expect(upsert).not.toHaveBeenCalled();
    await push.ativar();
    await push.sincronizar();
    expect(upsert).toHaveBeenCalledTimes(2);
  });

  it('inscrição que o servidor apagou é trocada por uma nova', async () => {
    sw.subscription.next({ endpoint: 'velha' });
    linha.mockResolvedValueOnce({ data: null, error: null });
    await push.sincronizar();
    expect(sw.unsubscribe).toHaveBeenCalledTimes(1);
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('inscrição que está no banco é mantida', async () => {
    sw.subscription.next({ endpoint: 'e' });
    await push.sincronizar();
    expect(sw.unsubscribe).not.toHaveBeenCalled();
    expect(upsert).toHaveBeenCalledTimes(1);
  });

  it('sem inscrição e sem permissão, convida a ativar', async () => {
    vi.stubGlobal('Notification', { permission: 'default' });
    await push.sincronizar();
    expect(upsert).not.toHaveBeenCalled();
    expect(push.semInscricao()).toBe(true);
  });

  it('desligado pelo usuário, não convida', async () => {
    await push.desativar(true);
    await push.sincronizar();
    expect(push.semInscricao()).toBe(false);
  });
});
