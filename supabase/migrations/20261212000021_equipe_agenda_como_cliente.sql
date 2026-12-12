-- Equipe agendando o próprio pet pela página pública paga o sinal como cliente.
-- Antes, criar_pedido gravava esse pedido como "equipe" (sem Pix), mas a revisão do agendamento mostrava o sinal
-- (sinal_previsto olha só o tutor). Agora, no canal do app, com o próprio tutor e sem encaixe, o pedido é gravado
-- como "tutor" e o Pix é criado. Antecedência e janela continuam de equipe, como na lista de horários
-- (dias_com_vaga, horarios_do_dia), para a tela não oferecer um horário que a criação recusaria.
-- O restante de criar_pedido é igual ao da migração 004 (create or replace mantém os grants).

create or replace function public.criar_pedido(
  p_petshop_id uuid,
  p_tutor_id uuid,
  p_itens jsonb,
  p_inicio timestamptz,
  p_canal public.canal_agendamento,
  p_chave_idempotencia text,
  p_profissional_id uuid default null,
  p_observacoes text default null,
  p_encaixe boolean default false
) returns jsonb
language plpgsql volatile security definer set search_path = '' as $$
declare
  v_loja public.petshop;
  v_equipe boolean := app.eh_equipe(p_petshop_id);
  v_servico boolean := coalesce(auth.role(), '') = 'service_role';
  v_criado_por_tipo public.criado_por_tipo;
  v_pedido uuid;
  v_prof uuid;
  v_inicio timestamptz := p_inicio;
  v_fim timestamptz;
  v_dur record;
  v_ag uuid;
  v_total int := 0;
  v_preco int;
begin
  -- Autorização ---------------------------------------------------------------
  if v_servico then
    v_criado_por_tipo := case when p_canal = 'whatsapp' then 'bot_whatsapp' else 'sistema' end;
  -- Quem é da equipe e agenda o próprio pet pelo app (página pública) faz um pedido de cliente: o sinal é cobrado
  -- como de qualquer tutor (migração 021). Encaixe continua da equipe.
  elsif v_equipe and not p_encaixe and p_canal in ('app_proprio', 'marketplace')
        and p_tutor_id is not null and p_tutor_id = app.tutor_atual() then
    v_criado_por_tipo := 'tutor';
  elsif v_equipe then
    v_criado_por_tipo := 'equipe';
  elsif p_tutor_id is not null and p_tutor_id = app.tutor_atual() then
    if p_canal not in ('app_proprio', 'marketplace') then
      raise exception 'canal não permitido para o tutor' using errcode = '42501';
    end if;
    v_criado_por_tipo := 'tutor';
  else
    raise exception 'sem permissão para agendar para este tutor' using errcode = '42501';
  end if;
  if p_encaixe and v_criado_por_tipo <> 'equipe' then
    raise exception 'só a equipe da loja faz encaixe' using errcode = '42501';
  end if;
  if coalesce(trim(p_chave_idempotencia), '') = '' then
    raise exception 'chave de idempotência obrigatória' using errcode = 'AG002';
  end if;

  select * into v_loja from public.petshop where id = p_petshop_id and ativo;
  if v_loja.id is null then
    raise exception 'loja não encontrada' using errcode = 'AG002';
  end if;

  -- Idempotência: a mesma chave devolve o pedido já criado -----------------------
  select id into v_pedido from public.pedido where petshop_id = p_petshop_id and chave_idempotencia = p_chave_idempotencia;
  if v_pedido is not null then
    return app.pedido_existente(v_pedido, p_tutor_id);
  end if;

  -- Escolha do profissional ---------------------------------------------------
  if p_encaixe then
    if p_profissional_id is null then
      raise exception 'escolha o profissional do encaixe' using errcode = 'AG002';
    end if;
    -- Só confere aptidão; a grade e os horários de trabalho são ignorados (a constraint ainda vale).
    if not exists (select 1 from app.duracoes(p_petshop_id, p_itens, p_profissional_id, p_tutor_id)) then
      raise exception 'o profissional não faz todos os serviços escolhidos' using errcode = 'AG002';
    end if;
    v_prof := p_profissional_id;
  else
    if not v_equipe and (v_inicio < now() + make_interval(mins => v_loja.antecedencia_minima_minutos)
        or (v_inicio at time zone v_loja.fuso)::date > (now() at time zone v_loja.fuso)::date + v_loja.janela_maxima_dias) then
      raise exception 'horário fora do período de agendamento da loja' using errcode = 'AG004';
    end if;
    -- "Qualquer profissional": quem tem menos minutos agendados no dia; empate pela ordem da loja.
    select s.profissional_id into v_prof
      from app.slots(p_petshop_id, p_itens, (v_inicio at time zone v_loja.fuso)::date,
                     (v_inicio at time zone v_loja.fuso)::date, p_profissional_id, p_tutor_id, false) s
      join public.profissional pr on pr.id = s.profissional_id
      left join lateral (
        select coalesce(sum(extract(epoch from a.fim - a.inicio)), 0) as ocupado
          from public.agendamento a
         where a.profissional_id = s.profissional_id
           and a.status not in ('cancelado', 'faltou')
           and (a.inicio at time zone v_loja.fuso)::date = (v_inicio at time zone v_loja.fuso)::date
      ) carga on true
     where s.inicio = v_inicio
     order by carga.ocupado, pr.ordem, pr.nome, pr.id
     limit 1;
    if v_prof is null then
      raise exception 'horário indisponível' using errcode = 'AG001';
    end if;
  end if;

  -- Gravação (tudo ou nada) ---------------------------------------------------
  begin
    insert into public.pedido (petshop_id, tutor_id, canal, chave_idempotencia, criado_por_tipo, criado_por)
    values (p_petshop_id, p_tutor_id, p_canal, p_chave_idempotencia, v_criado_por_tipo, auth.uid())
    returning id into v_pedido;
  exception when unique_violation then
    -- Outra requisição com a mesma chave chegou primeiro.
    select id into v_pedido from public.pedido where petshop_id = p_petshop_id and chave_idempotencia = p_chave_idempotencia;
    return app.pedido_existente(v_pedido, p_tutor_id);
  end;

  insert into public.tutor_petshop (petshop_id, tutor_id) values (p_petshop_id, p_tutor_id) on conflict do nothing;

  for v_dur in
    select d.ordem, d.duracao_minutos,
           (select i.pet_id from app.expandir_itens(p_petshop_id, p_itens, p_tutor_id) i where i.ordem = d.ordem limit 1) as pet_id
      from app.duracoes(p_petshop_id, p_itens, v_prof, p_tutor_id) d
     order by d.ordem
  loop
    v_fim := v_inicio + make_interval(mins => v_dur.duracao_minutos);
    select sum(i.preco_centavos) into v_preco
      from app.expandir_itens(p_petshop_id, p_itens, p_tutor_id) i where i.ordem = v_dur.ordem;

    begin
      insert into public.agendamento (petshop_id, pedido_id, tutor_id, pet_id, profissional_id, canal,
                                      inicio, fim, buffer_minutos, encaixe, preco_total_centavos, observacoes)
      values (p_petshop_id, v_pedido, p_tutor_id, v_dur.pet_id, v_prof, p_canal,
              v_inicio, v_fim, v_loja.buffer_minutos, p_encaixe, v_preco, nullif(trim(p_observacoes), ''))
      returning id into v_ag;
    exception when exclusion_violation then
      raise exception 'horário indisponível' using errcode = 'AG001';
    end;

    insert into public.agendamento_item (petshop_id, agendamento_id, servico_id, ordem, preco_centavos, duracao_minutos)
    select p_petshop_id, v_ag, i.servico_id, i.servico_ordem, i.preco_centavos,
           ceil(i.duracao_minutos * ps.fator_duracao)::int
      from app.expandir_itens(p_petshop_id, p_itens, p_tutor_id) i
      join public.profissional_servico ps on ps.profissional_id = v_prof and ps.servico_id = i.servico_id
     where i.ordem = v_dur.ordem;

    v_total := v_total + v_preco;
    v_inicio := v_fim + make_interval(mins => v_loja.buffer_minutos);
  end loop;

  update public.pedido set total_centavos = v_total where id = v_pedido;
  return app.resumo_pedido(v_pedido, p_tutor_id);
end $$;
