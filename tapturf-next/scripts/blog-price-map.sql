-- India's Turf Price Map (/blog/india-turf-price-map-2026): the two reads its
-- snapshot is made from. Read only. Run each, put the rows in a JSON file as
--   { "asOf": "YYYY-MM-DD" (the India day of the read), "cities": [rows of 1], "rates": [rows of 2] }
-- and run: node scripts/blog-price-map.mjs <that file>
-- The rules are the post's own ("About this data"): active venues, every
-- listed hourly rate above zero (a venue lists up to six), a city from 10
-- priced venues.

-- 1. Each city on the map.
with r as (
  select t.id, lower(btrim(t.city)) as city, v.p
    from public.turfs t
    cross join lateral (values (t.morning_price), (t.afternoon_price), (t.evening_price), (t.weekend_morning_price), (t.weekend_afternoon_price), (t.weekend_evening_price)) v(p)
   where t.is_active and v.p is not null and v.p > 0
), c as (
  select city, count(distinct id) as venues, percentile_cont(0.5) within group (order by p) as median, min(p) as lo, max(p) as hi
    from r
   group by city
  having count(distinct id) >= 10
)
select c.city, c.venues, c.median, c.lo, c.hi,
       (select count(*) from public.turfs t where t.is_active and lower(btrim(t.city)) = c.city) as listed
  from c
 order by c.median, c.city;

-- 2. The highest listed rates on any active venue (the top one, and enough rows to see every venue at the next rate).
select x.name, x.slug, x.area, x.city, x.top, x.at, x.m
  from (select t.name, t.slug, to_jsonb(t) ->> 'area' as area, lower(btrim(t.city)) as city, t.morning_price as m,
               r.p as top, r.k as at, row_number() over (partition by t.id order by r.p desc, r.o) as rn
          from public.turfs t
          cross join lateral (values (1, 'morning', t.morning_price), (2, 'afternoon', t.afternoon_price), (3, 'evening', t.evening_price),
                                     (4, 'weekend morning', t.weekend_morning_price), (5, 'weekend afternoon', t.weekend_afternoon_price), (6, 'weekend evening', t.weekend_evening_price)) r(o, k, p)
         where t.is_active and r.p > 0) x
 where x.rn = 1
 order by x.top desc, x.name
 limit 30;
