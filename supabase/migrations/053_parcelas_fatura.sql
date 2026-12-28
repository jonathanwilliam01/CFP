-- Parcela n cai sempre n faturas depois: mesmo dia do mês, puxado para dentro do ciclo (senão dia 30/31 pula ou dobra fatura)
create or replace function data_parcela(p_base date, p_n int, p_cartao uuid) returns date
language plpgsql stable set search_path = public as $$
declare
  c cartoes;
  d date := (p_base + make_interval(months => p_n))::date;
  m date;
begin
  select * into c from cartoes where id = p_cartao;
  if c.id is null then return d; end if;
  m := (calc_fatura(p_base, c.fechamento_dia, c.vencimento_dia, c.fecha_dias) + make_interval(months => p_n))::date;
  return greatest(
    least(d, fechamento_fatura(m, c.fechamento_dia, c.vencimento_dia, c.fecha_dias) - 1),
    fechamento_fatura((m - interval '1 month')::date, c.fechamento_dia, c.vencimento_dia, c.fecha_dias));
end $$;
revoke execute on function data_parcela from public, anon;
grant execute on function data_parcela to authenticated;

create or replace function criar_parcelamento(
  p_carteira uuid, p_descricao text, p_categoria uuid, p_cartao uuid,
  p_valor_parcela numeric, p_num int, p_primeira date, p_ini int default 1, p_valor_ultima numeric default null,
  p_tags text[] default '{}'
) returns uuid
language plpgsql set search_path = public as $$
declare
  pid uuid;
  i int;
begin
  insert into parcelamentos (carteira_id, descricao, categoria_id, cartao_id, valor_parcela, num_parcelas, primeira_data)
  values (p_carteira, p_descricao, p_categoria, p_cartao, p_valor_parcela, p_num, data_parcela(p_primeira, 1 - p_ini, p_cartao))
  returning id into pid;

  for i in p_ini..p_num loop
    insert into gastos (carteira_id, descricao, categoria_id, valor, data, forma, cartao_id, parcelamento_id, parcela, tags)
    values (
      p_carteira,
      p_descricao || ' (' || i || '/' || p_num || ')',
      p_categoria,
      case when i = p_num and p_valor_ultima is not null then p_valor_ultima else p_valor_parcela end,
      data_parcela(p_primeira, i - p_ini, p_cartao),
      case when p_cartao is null then 'debito' else 'cartao' end,
      p_cartao,
      pid,
      i,
      coalesce(p_tags, '{}')
    );
  end loop;
  return pid;
end $$;

create or replace function editar_parcelamento(
  p_id uuid, p_descricao text, p_categoria uuid, p_cartao uuid, p_valor_parcela numeric, p_num int, p_primeira date
) returns void
language plpgsql set search_path = public as $$
declare
  pc parcelamentos;
  i int;
begin
  select * into pc from parcelamentos where id = p_id;
  if pc.id is null then raise exception 'Parcelamento não encontrado'; end if;
  if p_num < 1 or p_num > 120 or p_valor_parcela <= 0 or coalesce(trim(p_descricao), '') = '' then raise exception 'Dados inválidos'; end if;

  update parcelamentos set descricao = trim(p_descricao), categoria_id = p_categoria, cartao_id = p_cartao,
    valor_parcela = p_valor_parcela, num_parcelas = p_num, primeira_data = p_primeira
  where id = p_id;

  delete from gastos where parcelamento_id = p_id and parcela > p_num;

  update gastos set
    descricao = trim(p_descricao) || ' (' || parcela || '/' || p_num || ')',
    categoria_id = p_categoria, valor = p_valor_parcela,
    data = data_parcela(p_primeira, parcela - 1, p_cartao),
    forma = case when p_cartao is null then 'debito' else 'cartao' end, cartao_id = p_cartao
  where parcelamento_id = p_id and parcela is not null;

  update gastos set
    descricao = trim(p_descricao) || coalesce(substring(descricao from ' \(antecipação.*$'), ''),
    categoria_id = p_categoria, forma = case when p_cartao is null then 'debito' else 'cartao' end, cartao_id = p_cartao
  where parcelamento_id = p_id and parcela is null;

  for i in pc.num_parcelas + 1 .. p_num loop
    insert into gastos (carteira_id, descricao, categoria_id, valor, data, forma, cartao_id, parcelamento_id, parcela)
    values (pc.carteira_id, trim(p_descricao) || ' (' || i || '/' || p_num || ')', p_categoria, p_valor_parcela,
      data_parcela(p_primeira, i - 1, p_cartao), case when p_cartao is null then 'debito' else 'cartao' end, p_cartao, p_id, i);
  end loop;
end $$;

-- Mudou o ciclo: refaz a fatura da aberta em diante; as parcelas seguem a primeira aberta, uma por fatura
create or replace function cartoes_ciclo() returns trigger
language plpgsql set search_path = public as $$
declare
  aberta date := calc_fatura(current_date, old.fechamento_dia, old.vencimento_dia, old.fecha_dias);
  ids uuid[];
begin
  select array_agg(id) into ids from gastos where cartao_id = new.id and forma = 'cartao' and fatura_mes >= aberta;
  update gastos set fatura_mes = null where id = any(ids);
  update gastos g set data = data_parcela(a.data, g.parcela - a.parcela, new.id)
  from (select distinct on (parcelamento_id) parcelamento_id, parcela, data from gastos
        where id = any(ids) and parcela is not null order by parcelamento_id, parcela) a
  where g.id = any(ids) and g.parcelamento_id = a.parcelamento_id and g.parcela > a.parcela;
  return null;
end $$;

-- Acerta o já gravado, só entre faturas abertas/futuras; a primeira parcela existente é a referência
with ref as (
  select distinct on (g.parcelamento_id) g.parcelamento_id, g.cartao_id, g.parcela, g.data,
    calc_fatura(g.data, c.fechamento_dia, c.vencimento_dia, c.fecha_dias) as fatura,
    calc_fatura(current_date, c.fechamento_dia, c.vencimento_dia, c.fecha_dias) as aberta
  from gastos g join cartoes c on c.id = g.cartao_id
  where g.forma = 'cartao' and g.parcelamento_id is not null and g.parcela is not null
  order by g.parcelamento_id, g.parcela
)
update gastos g set data = data_parcela(r.data, g.parcela - r.parcela, r.cartao_id)
from ref r
where g.parcelamento_id = r.parcelamento_id and g.cartao_id = r.cartao_id and g.parcela > r.parcela
  and g.fatura_mes >= r.aberta
  and (r.fatura + make_interval(months => g.parcela - r.parcela))::date >= r.aberta
  and g.fatura_mes <> (r.fatura + make_interval(months => g.parcela - r.parcela))::date;

with ref as (
  select distinct on (g.parcelamento_id) g.parcelamento_id, g.cartao_id, g.parcela, g.data,
    calc_fatura(g.data, c.fechamento_dia, c.vencimento_dia, c.fecha_dias) as fatura
  from gastos g join cartoes c on c.id = g.cartao_id
  where g.forma = 'cartao' and g.parcelamento_id is not null and g.parcela is not null
  order by g.parcelamento_id, g.parcela
)
update parcelamentos p set primeira_data = data_parcela(r.data, 1 - r.parcela, r.cartao_id)
from ref r join cartoes c on c.id = r.cartao_id
where p.id = r.parcelamento_id and p.cartao_id = r.cartao_id
  and calc_fatura(p.primeira_data, c.fechamento_dia, c.vencimento_dia, c.fecha_dias) <> (r.fatura - make_interval(months => r.parcela - 1))::date;
