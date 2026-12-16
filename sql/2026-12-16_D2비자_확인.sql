-- 등록완료자 D-2 비자 발급 확인 칸 추가 (2026-12-16)
-- Supabase > SQL Editor 에 붙여 넣고 Run. 여러 번 실행해도 안전합니다.
--   d2_needed    : D-2 발급 필요 여부를 직접 바꾼 값 (비어 있으면 비자 종류로 자동 판단)
--   d2_bank_at   : 예금잔고증명을 받은 것으로 체크한 시각
--   d2_letter_at : 표준입학허가서를 발급한 것으로 체크한 시각

alter table public.applicants
  add column if not exists d2_needed boolean,
  add column if not exists d2_bank_at timestamptz,
  add column if not exists d2_letter_at timestamptz;

grant select (d2_needed, d2_bank_at, d2_letter_at), insert (d2_needed, d2_bank_at, d2_letter_at), update (d2_needed, d2_bank_at, d2_letter_at)
  on public.applicants to authenticated;

-- 확인: 3 이면 성공
select 'D-2 확인 칸' as 확인, count(*) as 값 from information_schema.columns
 where table_schema = 'public' and table_name = 'applicants' and column_name in ('d2_needed', 'd2_bank_at', 'd2_letter_at');
