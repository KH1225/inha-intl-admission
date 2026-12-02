-- 면접평가: '면접불참' 판정 추가 (2026-12-02)
-- Supabase > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
--
-- 면접위원(학과 쪽·국제교류원 쪽)이 평가 카드에서 [면접불참]을 누르면
-- 3개 항목(A/B/C) 없이 판정을 '면접불참'으로 저장·제출할 수 있게 합니다.
-- 합격/불합격 판정은 자동으로 바꾸지 않습니다. 지원자 상태는 지금처럼 국제교류팀이 정합니다.
-- 아래 함수는 바로 전 버전(2026-11-25_학과_판정_보류허용.sql)과 같고, 면접불참 처리 부분만 추가되었습니다.

-- 1) 판정(result) 칸이 정해진 값만 받도록 되어 있으면 '면접불참'도 받도록 넓힙니다.
do $$
declare
  v_type text; v_udt text; c record; v_dropped boolean := false;
begin
  select data_type, udt_name into v_type, v_udt
    from information_schema.columns
   where table_schema = 'public' and table_name = 'interview_evaluations' and column_name = 'result';
  if v_type = 'USER-DEFINED' then
    execute format('alter type public.%I add value if not exists %L', v_udt, '면접불참');
  end if;
  for c in select conname from pg_constraint
            where conrelid = 'public.interview_evaluations'::regclass and contype = 'c'
              and pg_get_constraintdef(oid) ilike '%result%' and pg_get_constraintdef(oid) not ilike '%item%'
              and pg_get_constraintdef(oid) not ilike '%면접불참%'
  loop
    execute format('alter table public.interview_evaluations drop constraint %I', c.conname);
    raise notice '판정 제한 % 을(를) 면접불참 포함으로 바꿉니다', c.conname;
    v_dropped := true;
  end loop;
  if v_dropped and not exists (select 1 from pg_constraint where conrelid = 'public.interview_evaluations'::regclass and conname = 'interview_evaluations_result_values') then
    alter table public.interview_evaluations add constraint interview_evaluations_result_values
      check (result is null or result in ('합격', '불합격', '보류', '면접불참'));
  end if;
end $$;

-- 2) 평가 저장 규칙
CREATE OR REPLACE FUNCTION public.trg_eval_guard()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r          text := coalesce(public.current_role_name(), '');
  st         public.app_status;
  v_complete boolean;
  v_has_c    boolean;
begin
  if auth.uid() is null then
    return new;
  end if;

  if r not in ('admin', 'dept', 'director', 'staff') then
    raise exception '면접 평가 입력 권한이 없습니다';
  end if;

  if r = 'director' then
    if new.evaluator_type <> '원장' then
      raise exception '국제교류원장은 원장 평가만 입력할 수 있습니다';
    end if;
    select a.status into st from public.applicants a where a.id = new.applicant_id;
    if st is distinct from '면접심사' then
      raise exception '면접심사 단계의 지원자만 평가를 입력할 수 있습니다';
    end if;
  end if;

  if r = 'dept' then
    if new.evaluator_type <> '학과장' then
      raise exception '학과장은 학과장 평가만 입력할 수 있습니다';
    end if;
    select a.status into st from public.applicants a where a.id = new.applicant_id;
    if st is distinct from '면접심사' then
      raise exception '면접심사 단계의 지원자만 평가를 입력할 수 있습니다';
    end if;
    if tg_op = 'UPDATE' then
      if old.submitted then
        raise exception '이미 제출된 평가표입니다. 수정이 필요하면 국제교류팀에 문의하세요';
      end if;
    end if;
  end if;

  -- (2026-11-25 추가) 국제교류팀: 면접위원으로 배정된 지원자의 국제교류원 평가만
  if r = 'staff' then
    if new.evaluator_type <> '원장'
       or not public.is_assigned_evaluator(new.applicant_id::text, '원장') then
      raise exception '면접위원으로 배정된 지원자의 국제교류원 평가만 입력할 수 있습니다';
    end if;
    select a.status into st from public.applicants a where a.id = new.applicant_id;
    if st is distinct from '면접심사' then
      raise exception '면접심사 단계의 지원자만 평가를 입력할 수 있습니다';
    end if;
    if tg_op = 'UPDATE' then
      if old.submitted then
        raise exception '이미 제출된 평가표입니다. 수정이 필요하면 총괄관리자에게 문의하세요';
      end if;
    end if;
  end if;

  -- 자동 판정: C가 하나라도 있으면 불합격, 없으면 합격
  v_complete := new.item1 is not null and new.item2 is not null and new.item3 is not null;

  if new.result = '면접불참' then
    -- (2026-12-02 추가) 면접불참: 3개 항목 평가 없이 판정만 '면접불참'으로 저장·제출
    new.item1 := null; new.item2 := null; new.item3 := null;
    v_complete := true;
  elsif v_complete then
    v_has_c := new.item1 = 'C' or new.item2 = 'C' or new.item3 = 'C';
    if v_has_c then
      new.result := '불합격';
    elsif new.result in ('보류', '불합격') then
      null;                                  -- 평가자가 직접 선택한 보류/불합격은 유지 (2026-11-25: 학과 쪽도 원장과 동일)
    else
      new.result := '합격';
    end if;
  else
    new.result := null;                      -- 3개 항목을 다 입력하기 전에는 판정 없음
  end if;

  -- 제출 조건
  if new.submitted then
    if not v_complete then
      raise exception '3개 항목을 모두 평가하거나 면접불참을 선택해야 제출할 수 있습니다';
    end if;
    if new.evaluator_type = '원장' and coalesce(btrim(new.comment), '') = '' then
      null; -- 종합심사의견 선택 입력으로 변경 (2026-11-11)
    end if;
    if tg_op = 'INSERT' then
      new.submitted_at := now();
    elsif not old.submitted then
      new.submitted_at := now();
    else
      new.submitted_at := old.submitted_at;
    end if;
  else
    new.submitted_at := null;
  end if;

  -- 평가자 기록: 총괄관리자가 수정(오류 정정·제출 취소)해도 평가자는 원래 평가자로 유지
  if r = 'admin' and tg_op = 'UPDATE' then
    new.evaluated_by := old.evaluated_by;
  else
    new.evaluated_by := auth.uid();
  end if;
  new.updated_at := now();
  return new;
end $function$;

-- 확인: '면접불참 허용' 이 true 이면 성공입니다.
select '면접불참 허용' as 확인,
       (pg_get_functiondef('public.trg_eval_guard()'::regprocedure) like '%면접불참%')::text as 값;
