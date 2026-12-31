-- 등록취소 상태 추가 (2026-12-31)
-- Supabase > SQL Editor 에 통째로 붙여 넣고 Run 을 한 번 누르세요. 여러 번 실행해도 안전합니다.
-- 기존 지원자 자료는 바뀌지 않습니다.

alter type public.app_status add value if not exists '등록취소';

-- 확인: 아래 결과에 등록취소가 보이면 성공입니다.
select e.enumlabel as 심사진행상태
  from pg_enum e
 where e.enumtypid = 'public.app_status'::regtype
 order by e.enumsortorder;
