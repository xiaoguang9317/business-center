-- Job Applications: a profile's location is one of four regions, and each
-- application keeps the time zone it was applied in.

UPDATE job_profiles SET location = CASE
    WHEN location ~* '^(us|usa|united states|america|north america)$' OR location ~* '(new york|san francisco|seattle|austin|chicago|boston|los angeles|texas|california)' THEN 'US'
    WHEN location ~* '^(eu|europe|uk|united kingdom)$' OR location ~* '(london|berlin|paris|amsterdam|germany|france|spain|italy|poland|netherlands|ireland|sweden)' THEN 'EU'
    WHEN location ~* '^(asia|apac)$' OR location ~* '(china|shanghai|beijing|shenzhen|hong kong|taiwan|japan|tokyo|korea|seoul|singapore|india|vietnam|philippines|indonesia|malaysia|thailand)' THEN 'ASIA'
    WHEN location ~* '^(latam|latin america|south america)$' OR location ~* '(brazil|mexico|argentina|colombia|chile|peru|uruguay)' THEN 'LATAM'
    ELSE '' END;
ALTER TABLE job_profiles ADD CONSTRAINT job_profiles_location_check CHECK (location IN ('', 'US', 'EU', 'ASIA', 'LATAM'));

-- IANA zone (e.g. "America/Chicago") or a fixed offset ("UTC-05:00"); '' = server default
ALTER TABLE job_applications ADD COLUMN applied_tz text NOT NULL DEFAULT '';
