-- 등록완료자 입국일자·항공편·기숙사 입실일자 칸 추가 (2026-12-31)
-- Supabase > SQL Editor 에 통째로 붙여 넣고 Run. 여러 번 실행해도 안전합니다. 기존 자료는 바뀌지 않습니다.
--   abroad         : 국외 체류 여부를 직접 고른 값 (비어 있으면 비자 종류로 자동 판단)
--   arrival_date   : 입국일자 (한국 도착일)
--   arrival_flight : 항공편 (예: KE902)
--   dorm_in_date   : 기숙사 입실일자 (선입사 비용은 이 날짜와 객실 유형으로 화면에서 자동 계산)

alter table public.applicants
  add column if not exists abroad boolean,
  add column if not exists arrival_date date,
  add column if not exists arrival_flight text,
  add column if not exists dorm_in_date date;

grant select (abroad, arrival_date, arrival_flight, dorm_in_date),
      insert (abroad, arrival_date, arrival_flight, dorm_in_date),
      update (abroad, arrival_date, arrival_flight, dorm_in_date)
  on public.applicants to authenticated;

-- 확인: 4 이면 성공
select '입국·입실 칸' as 확인, count(*) as 값 from information_schema.columns
 where table_schema = 'public' and table_name = 'applicants'
   and column_name in ('abroad', 'arrival_date', 'arrival_flight', 'dorm_in_date');
