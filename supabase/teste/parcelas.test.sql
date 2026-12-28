begin;
create temp table ids (chave text primary key, id uuid);
grant all on ids to authenticated;
insert into ids values ('u', teste_usuario('parc@t')), ('c', gen_random_uuid()), ('k', gen_random_uuid());
insert into carteiras (id, nome, criado_por) select (select id from ids where chave = 'c'), 'p', (select id from ids where chave = 'u');
insert into carteira_membros (carteira_id, user_id, nome, papel)
  select (select id from ids where chave = 'c'), (select id from ids where chave = 'u'), 'u', 'dono';
insert into cartoes (id, carteira_id, nome, fechamento_dia, vencimento_dia, fecha_dias)
  select (select id from ids where chave = 'k'), (select id from ids where chave = 'c'), 'nu', 31, 7, 7;

do $$
declare
  v_c uuid := (select id from ids where chave = 'c');
  v_k uuid := (select id from ids where chave = 'k');
  pid uuid;
  meses text;
begin
  perform teste_como((select id from ids where chave = 'u'));

  pid := criar_parcelamento(v_c, 'monitor', null, v_k, 58.9, 10, '2030-09-30', 2);
  select string_agg(to_char(fatura_mes, 'MM'), ' ' order by parcela) into meses from gastos where parcelamento_id = pid;
  assert meses = '11 12 01 02 03 04 05 06 07', 'importada: ' || meses;

  perform editar_parcelamento(pid, 'monitor', null, v_k, 58.9, 12, (select primeira_data from parcelamentos where id = pid));
  select string_agg(to_char(fatura_mes, 'MM'), ' ' order by parcela) into meses from gastos where parcelamento_id = pid;
  assert meses = '11 12 01 02 03 04 05 06 07 08 09', 'editada: ' || meses;

  update cartoes set fecha_dias = 10 where id = v_k;
  select string_agg(to_char(fatura_mes, 'MM'), ' ' order by parcela) into meses from gastos where parcelamento_id = pid;
  assert meses = '11 12 01 02 03 04 05 06 07 08 09' or meses = '12 01 02 03 04 05 06 07 08 09 10', 'ciclo: ' || meses;

  perform teste_sistema();
end $$;
rollback;
