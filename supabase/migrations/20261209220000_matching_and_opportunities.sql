-- Migration: Matching e distribuicao de oportunidades (versao corrigida).
--
-- A versao original deste arquivo era invalida e nao aplicavel (indice em
-- coluna inexistente opportunity_matches.category_id, status 'matched' fora
-- do enum opportunity_status, colunas inexistentes, funcoes de escrita
-- declaradas STABLE, ST_Distance sem qualificacao com search_path vazio e
-- GRANT EXECUTE sem sintaxe valida). O arquivo foi corrigido no lugar,
-- mantendo nome e versao, sem apagar o historico.
--
-- Seguranca de historico: nao se presume o estado de nenhum banco remoto.
-- A migration corretiva posterior 20261215193000_matching_hardening.sql
-- reaplica exatamente este mesmo estado final de forma idempotente. Assim:
-- se esta versao nunca foi aplicada, ela aplica e a corretiva e um no-op
-- seguro; se uma versao antiga foi aplicada manualmente em parte, a
-- corretiva remove as funcoes inseguras e converge para este estado; se
-- esta versao ja consta como aplicada, a corretiva ainda garante o estado
-- final. Nenhuma das duas apaga dados nem historico de oportunidades.
--
-- Matching e distribuicao de oportunidades (estado final convergente).
--
-- Decisoes de produto aplicadas:
--   * Custo do lead vem exclusivamente de public.credit_pricing_rules.
--     Sem regra ativa aplicavel, nenhuma oportunidade e gerada (sem formula
--     e sem preco padrao). O custo e copiado para o match na geracao e nao
--     muda depois, mesmo se a regra for alterada.
--   * Limite de profissionais por pedido e parametro da funcao canonica
--     (padrao inicial 5, validado entre 1 e 100); o job agendado e o unico
--     ponto de configuracao operacional desse valor.
--   * Profissionais ativos (profiles.status = 'active'), verificacao
--     'rejected' excluida, 'verified' com prioridade, 'pending' participa.
--   * Categoria/subcategoria, area ativa e distancia real PostGIS dentro
--     do raio sao respeitados.
--   * Historico preservado: expiracao e update de status para 'expired',
--     nunca DELETE; matches existentes nunca sao atualizados pela geracao
--     (unlocked/expired/withdrawn jamais ressuscitam).
--   * Geracao/processamento executaveis apenas por service_role. A consulta
--     oficial do profissional continua public.list_my_opportunities, que
--     deriva o perfil da sessao.
--   * Outbox: eventos 'request.published' sao reivindicados com
--     FOR UPDATE SKIP LOCKED, com tentativas, backoff exponencial, teto de
--     tentativas e recuperacao de eventos presos em 'processing'.
--
-- Tipos orfaos match_source/match_status de uma versao antiga desta
-- migration, se existirem em algum banco, sao deixados intactos: nao sao
-- usados pelo estado final e remove-los seria destrutivo sem necessidade.

-- Remove funcoes inseguras/duplicadas da versao antiga, se existirem.
-- distribute_opportunities aceitava professional_profile_id arbitrario sem
-- checar a sessao; match_service_requests duplicava a geracao com criterios
-- divergentes; calculate_professional_distance expunha distancia entre ids
-- arbitrarios; calculate_distance_meters nao e necessaria (a geracao usa
-- extensions.st_distance direto entre geographies); a assinatura antiga de
-- generate_opportunity_matches(integer) e substituida pela canonica
-- (uuid, integer).
drop function if exists public.distribute_opportunities(uuid, integer);
drop function if exists public.match_service_requests(integer, uuid);
drop function if exists public.calculate_professional_distance(uuid, uuid);
drop function if exists public.calculate_distance_meters(double precision, double precision, double precision, double precision);
drop function if exists public.generate_opportunity_matches(integer);

-- Apoia a expiracao de oportunidades ofertadas vencidas.
create index if not exists opportunity_matches_offered_expiry_idx
  on public.opportunity_matches (expires_at)
  where status = 'offered';

-- Funcao canonica de geracao. Retorna quantos matches foram inseridos.
-- Idempotente: lock por pedido + unique(request_id, professional_profile_id)
-- + ON CONFLICT DO NOTHING; reexecutar insere zero e nao altera matches
-- existentes (preco, distancia e status sao preservados).
create or replace function public.generate_opportunity_matches(
  p_request_id uuid,
  p_max_professionals integer default 5
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request public.service_requests%rowtype;
  v_location extensions.geography;
  v_credits_cost integer;
  v_inserted integer := 0;
begin
  if p_request_id is null
     or p_max_professionals is null
     or p_max_professionals < 1
     or p_max_professionals > 100 then
    raise exception 'invalid matching parameters';
  end if;

  -- Serializa geracoes simultaneas para o mesmo pedido.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtextextended('matching:' || p_request_id::text, 0)
  );

  select r.*
    into v_request
    from public.service_requests r
   where r.id = p_request_id
   for update;

  if not found
     or v_request.status <> 'open'
     or (v_request.expires_at is not null and v_request.expires_at <= now()) then
    return 0;
  end if;

  select rl.location
    into v_location
    from public.request_locations rl
   where rl.request_id = p_request_id;

  if v_location is null then
    return 0;
  end if;

  -- Preco exclusivamente de credit_pricing_rules. Especificidade:
  -- subcategoria+cidade (50) > categoria+cidade (40) > subcategoria (30)
  -- > categoria (20) > cidade (10) > global (0); depois priority maior,
  -- regra mais recente e id, para desempate deterministico.
  select rule.credits_cost
    into v_credits_cost
    from public.credit_pricing_rules rule
   where rule.active
     and (rule.category_id is null
          or rule.category_id = v_request.category_id
          or rule.category_id = v_request.subcategory_id)
     and (rule.city_id is null or rule.city_id = v_request.city_id)
   order by
     case
       when rule.category_id is not null
            and rule.category_id = v_request.subcategory_id
            and rule.city_id is not null then 50
       when rule.category_id is not null
            and rule.category_id = v_request.category_id
            and rule.city_id is not null then 40
       when rule.category_id is not null
            and rule.category_id = v_request.subcategory_id then 30
       when rule.category_id is not null then 20
       when rule.city_id is not null then 10
       else 0
     end desc,
     rule.priority desc,
     rule.updated_at desc,
     rule.id asc
   limit 1;

  -- Sem regra aplicavel nao ha oportunidade cobravel.
  if v_credits_cost is null then
    return 0;
  end if;

  with eligible as (
    select
      pd.profile_id as professional_profile_id,
      pd.verification_state,
      min(extensions.st_distance(area.center, v_location)) as distance_meters
    from public.profiles p
    join public.professional_details pd
      on pd.profile_id = p.id
    join public.professional_service_areas area
      on area.professional_profile_id = pd.profile_id
     and area.active
     and extensions.st_dwithin(area.center, v_location, (area.radius_km * 1000)::double precision)
    where p.role = 'professional'
      and p.status = 'active'
      and pd.verification_state <> 'rejected'
      and exists (
        select 1
          from public.professional_categories pc
         where pc.professional_profile_id = pd.profile_id
           and (pc.category_id = v_request.category_id
                or pc.category_id = v_request.subcategory_id)
      )
    group by pd.profile_id, pd.verification_state
  ),
  ranked as (
    select e.professional_profile_id, e.distance_meters
      from eligible e
     order by
       case when e.verification_state = 'verified' then 0 else 1 end asc,
       e.distance_meters asc,
       e.professional_profile_id asc
     limit p_max_professionals
  ),
  inserted as (
    insert into public.opportunity_matches (
      request_id,
      professional_profile_id,
      status,
      distance_meters,
      credits_cost,
      offered_at,
      expires_at
    )
    select
      p_request_id,
      ranked.professional_profile_id,
      'offered',
      round(ranked.distance_meters)::integer,
      v_credits_cost,
      now(),
      v_request.expires_at
    from ranked
    on conflict (request_id, professional_profile_id) do nothing
    returning id
  )
  select count(*)::integer into v_inserted from inserted;

  return v_inserted;
end;
$$;

revoke all on function public.generate_opportunity_matches(uuid, integer)
  from public, anon, authenticated;
grant execute on function public.generate_opportunity_matches(uuid, integer)
  to service_role;

comment on function public.generate_opportunity_matches(uuid, integer) is
  'Canonical idempotent matching generation. Price only from credit_pricing_rules; service_role only.';

-- Expiracao preservando historico: apenas offered -> expired.
create or replace function public.expire_opportunity_matches()
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_updated integer := 0;
begin
  update public.opportunity_matches m
     set status = 'expired'
    from public.service_requests r
   where r.id = m.request_id
     and m.status = 'offered'
     and (
       (m.expires_at is not null and m.expires_at <= now())
       or r.status <> 'open'
       or (r.expires_at is not null and r.expires_at <= now())
     );

  get diagnostics v_updated = row_count;
  return v_updated;
end;
$$;

revoke all on function public.expire_opportunity_matches()
  from public, anon, authenticated;
grant execute on function public.expire_opportunity_matches()
  to service_role;

comment on function public.expire_opportunity_matches() is
  'Expires offered matches by status update, preserving history; service_role only.';

-- Processamento da outbox (somente eventos request.published; outros tipos
-- tem consumidores proprios e nao sao tocados). Claim e processamento na
-- mesma transacao com SKIP LOCKED; subtransacao por evento para uma falha
-- nao derrubar o lote. Tentativas: teto de 5; backoff 2^attempts minutos
-- com teto de 60; eventos presos em processing ha mais de 10 minutos sao
-- reivindicados de novo. Pedido inelegivel ou sem regra de preco nao e
-- erro: o evento conclui done com zero matches (contado em skipped) e o
-- sweep pode reprocessar o pedido depois, ex. apos criacao de regra.
create or replace function public.process_matching_outbox(
  p_batch_size integer default 50,
  p_max_professionals integer default 5
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_event record;
  v_attempts integer;
  v_inserted integer;
  v_processed integer := 0;
  v_done integer := 0;
  v_retried integer := 0;
  v_failed integer := 0;
  v_skipped integer := 0;
  v_matches_created integer := 0;
begin
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 500
     or p_max_professionals is null
     or p_max_professionals < 1 or p_max_professionals > 100 then
    raise exception 'invalid matching outbox parameters';
  end if;

  for v_event in
    select e.id, e.aggregate_id, e.attempts
      from public.outbox_events e
     where e.event_type = 'request.published'
       and (
         (e.status = 'pending' and e.available_at <= now())
         or (e.status = 'processing'
             and e.locked_at is not null
             and e.locked_at < now() - interval '10 minutes')
       )
     order by e.available_at asc, e.created_at asc
     limit p_batch_size
     for update skip locked
  loop
    v_processed := v_processed + 1;
    v_attempts := v_event.attempts + 1;

    begin
      update public.outbox_events
         set status = 'processing',
             locked_at = now(),
             attempts = v_attempts
       where id = v_event.id;

      v_inserted := public.generate_opportunity_matches(
        v_event.aggregate_id, p_max_professionals
      );

      update public.outbox_events
         set status = 'done',
             locked_at = null,
             processed_at = now(),
             last_error = null
       where id = v_event.id;

      v_done := v_done + 1;
      v_matches_created := v_matches_created + v_inserted;
      if v_inserted = 0 then
        v_skipped := v_skipped + 1;
      end if;
    exception when others then
      if v_attempts >= 5 then
        update public.outbox_events
           set status = 'failed',
               locked_at = null,
               attempts = v_attempts,
               last_error = left(sqlerrm, 500)
         where id = v_event.id;
        v_failed := v_failed + 1;
      else
        update public.outbox_events
           set status = 'pending',
               locked_at = null,
               attempts = v_attempts,
               available_at = now() + pg_catalog.make_interval(
                 mins => least(60, pg_catalog.power(2, v_attempts)::integer)
               ),
               last_error = left(sqlerrm, 500)
         where id = v_event.id;
        v_retried := v_retried + 1;
      end if;
    end;
  end loop;

  return pg_catalog.jsonb_build_object(
    'processed', v_processed,
    'done', v_done,
    'retried', v_retried,
    'failed', v_failed,
    'skipped', v_skipped,
    'matches_created', v_matches_created
  );
end;
$$;

revoke all on function public.process_matching_outbox(integer, integer)
  from public, anon, authenticated;
grant execute on function public.process_matching_outbox(integer, integer)
  to service_role;

comment on function public.process_matching_outbox(integer, integer) is
  'Claims and processes request.published outbox events with retry/backoff and stale-lock recovery; service_role only.';

-- Sweep de reprocessamento: pedidos abertos sem nenhum match e sem evento
-- pendente/processando (ex.: regra de preco criada depois da publicacao).
-- Idempotente pelo mesmo mecanismo da funcao canonica.
create or replace function public.sweep_open_requests_for_matching(
  p_batch_size integer default 50,
  p_max_professionals integer default 5
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_request record;
  v_total integer := 0;
begin
  if p_batch_size is null or p_batch_size < 1 or p_batch_size > 500
     or p_max_professionals is null
     or p_max_professionals < 1 or p_max_professionals > 100 then
    raise exception 'invalid matching sweep parameters';
  end if;

  for v_request in
    select r.id
      from public.service_requests r
     where r.status = 'open'
       and (r.expires_at is null or r.expires_at > now())
       and not exists (
         select 1 from public.opportunity_matches m where m.request_id = r.id
       )
       and not exists (
         select 1
           from public.outbox_events e
          where e.event_type = 'request.published'
            and e.aggregate_id = r.id
            and e.status in ('pending', 'processing')
       )
     order by r.published_at asc nulls last, r.created_at asc
     limit p_batch_size
  loop
    v_total := v_total + public.generate_opportunity_matches(
      v_request.id, p_max_professionals
    );
  end loop;

  return v_total;
end;
$$;

revoke all on function public.sweep_open_requests_for_matching(integer, integer)
  from public, anon, authenticated;
grant execute on function public.sweep_open_requests_for_matching(integer, integer)
  to service_role;

comment on function public.sweep_open_requests_for_matching(integer, integer) is
  'Reprocesses open requests without matches (e.g. pricing rule created later); service_role only.';
