CREATE OR REPLACE FUNCTION speechy_web.attempt_percent(items jsonb,answers jsonb,score integer) RETURNS integer
LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE SET search_path=pg_catalog AS $fn$
  SELECT CASE WHEN sum(weight)=0 OR sum(weight) IS NULL THEN NULL
    WHEN NOT bool_or(it ? 'weight' OR coalesce(it->>'required'='false',false)) THEN round(100.0*$3 / count(*))::integer
    ELSE round(100.0*sum(CASE WHEN ans->>'correct'='true' THEN weight ELSE 0 END) / sum(weight))::integer END
  FROM jsonb_array_elements($1) WITH ORDINALITY AS q(it,n)
  CROSS JOIN LATERAL (SELECT $2->((n-1)::int) AS ans) a
  CROSS JOIN LATERAL (SELECT CASE WHEN it->>'required'='false' AND ans->>'skipped'='true' THEN 0
    WHEN it->>'weight' ~ '^(10|[1-9])$' THEN (it->>'weight')::int ELSE 1 END AS weight) w;
$fn$;
