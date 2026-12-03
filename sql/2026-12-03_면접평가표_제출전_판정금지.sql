-- 면접평가표 제출 전에는 최종합격/불합격으로 바꿀 수 없게 하기 (2026-12-03)
-- Supabase > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
--
-- 면접심사 중인 지원자는 학과 쪽('학과장')과 국제교류원 쪽('원장') 면접평가표가
-- 모두 제출돼야 심사상태를 '최종합격' 또는 '불합격'으로 바꿀 수 있습니다.
--   - 면접불참으로 제출한 평가표도 제출로 봅니다.
--   - 서류심사·보완요청으로 되돌리기, 접수취소는 지금처럼 할 수 있습니다.
--   - 총괄관리자도 같은 규칙을 따릅니다 (화면 우회·직접 수정 방지).

CREATE OR REPLACE FUNCTION public.trg_status_need_evals()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_missing text;
begin
  if old.status::text = '면접심사'
     and new.status is distinct from old.status
     and new.status::text in ('최종합격', '불합격') then
    select string_agg(case t when '학과장' then '학과' else '국제교류원' end, '·' order by t desc)
      into v_missing
      from unnest(array['학과장', '원장']) as t
     where not exists (select 1 from public.interview_evaluations e
                        where e.applicant_id = new.id
                          and e.evaluator_type::text = t
                          and e.submitted);
    if v_missing is not null then
      raise exception '면접평가표가 아직 제출되지 않았습니다 (미제출: %). 평가표가 모두 제출된 뒤에 최종합격/불합격으로 바꿀 수 있습니다', v_missing;
    end if;
  end if;
  return new;
end $function$;

drop trigger if exists applicants_status_need_evals on public.applicants;
create trigger applicants_status_need_evals before update of status on public.applicants
  for each row execute function public.trg_status_need_evals();

-- 확인: 아래 결과가 1 이면 적용된 것입니다.
select '평가표 제출 전 판정 금지' as 확인, count(*) as 값
  from pg_trigger where tgname = 'applicants_status_need_evals';
