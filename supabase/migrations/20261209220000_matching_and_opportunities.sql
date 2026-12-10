-- Migration: Matching, distribution of opportunities and proposal system
-- Stage 7 of VivaOfício

-- Create enum type for match source if not exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'match_source') THEN
        CREATE TYPE public.match_source AS ENUM ('category', 'service_area', 'geographic');
    END IF;
END
$$;

-- Create enum type for match status if not exists
DO $$
BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_type WHERE typname = 'match_status') THEN
        CREATE TYPE public.match_status AS ENUM ('matched', 'offered', 'unlocked', 'expired', 'withdrawn');
    END IF;
END
$$;

-- Create index for faster category-based matching
CREATE INDEX IF NOT EXISTS idx_opportunity_matches_category_status
ON public.opportunity_matches(category_id, status, offered_at desc);

-- Create index for geographic matching with GIST
CREATE INDEX IF NOT EXISTS idx_professional_service_areas_geo_gist
ON public.professional_service_areas USING gist(center);

-- Create function to calculate distance between two points in meters using PostGIS
CREATE OR REPLACE FUNCTION public.calculate_distance_meters(
    p_lat1 double precision, p_lon1 double precision,
    p_lat2 double precision, p_lon2 double precision
)
RETURNS integer
LANGUAGE sql
IMMUTABLE
STRICT
SET search_path = ''
AS $$
SELECT floor(
    (SELECT round(
        ST_Distance(
            extensions.st_setsrid(extensions.st_makepoint(p_lon1, p_lat1), 4326)::extensions.geography,
            extensions.st_setsrid(extensions.st_makepoint(p_lon2, p_lat2), 4326)::extensions.geography
        )
    ))
);
$$;

-- Function: public.generate_opportunity_matches
-- Generates opportunity matches between service requests and compatible professionals
-- Considers: category, service area, and geographic proximity
CREATE OR REPLACE FUNCTION public.generate_opportunity_matches(
    p_batch_size integer default 50
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_request_count integer;
    v_professional_count integer;
    v_inserted integer := 0;
    v_request record;
    v_prof record;
    v_distance integer;
    v_cost integer;
BEGIN
    -- Calculate cost based on category and city
    -- For now, use a simple cost model; can be enhanced with credit_pricing_rules

    -- Clear expired/withdrawn matches older than 24h to avoid accumulation
    DELETE FROM public.opportunity_matches
    WHERE status IN ('offered', 'matched')
    AND offered_at < now() - interval '24 hours';

    -- Process service requests that don't have matches yet
    FOR v_request IN
        SELECT s.id, s.category_id, s.city_id, s.status,
               c.name as city_name, c.state_code
        FROM public.service_requests s
        JOIN public.cities c ON s.city_id = c.id
        WHERE s.status = 'open'
        AND NOT EXISTS (
            SELECT 1 FROM public.opportunity_matches m
            WHERE m.request_id = s.id AND m.status = 'offered'
        )
    LOOP
        -- Find compatible professionals for this request
        FOR v_prof IN
            SELECT p.id, pc.business_name, p.verification_state,
                   pc.category_id as professional_category,
                   psa.city_id as area_city_id,
                   psa.radius_km
            FROM public.profiles p
            JOIN public.professional_details pd ON p.id = pd.profile_id
            JOIN public.professional_categories pc ON pd.id = pc.professional_profile_id
            JOIN public.professional_service_areas psa ON p.id = psa.professional_profile_id
            WHERE p.role = 'professional'
            AND p.status = 'active'
            AND pc.category_id = v_request.category_id
            AND psa.active = true
            -- Check if request city is within professional's service area
            AND (psa.city_id = v_request.city_id OR NOT EXISTS (
                SELECT 1 FROM public.cities req_city
                WHERE req_city.id = v_request.city_id
                AND NOT EXISTS (
                    SELECT 1 FROM public.cities prof_city
                    WHERE prof_city.id = psa.city_id
                    AND prof_city.name = req_city.name
                    AND prof_city.state_code = req_city.state_code
                )
            ))
            AND psa.radius_km > 0
            ORDER BY psa.radius_km
            LIMIT 10
        LOOP
            -- Calculate distance if both have coordinates
            v_distance := 0;
            IF v_prof.radius_km > 0 AND v_request.city_id IS NOT NULL THEN
                -- Get the city center point for distance calculation
                -- Use a simple approach: if same city, distance is 0; otherwise estimate
                IF v_prof.area_city_id = v_request.city_id THEN
                    v_distance := 0;
                ELSE
                    -- Different cities - estimate using radius, cap at radius
                    v_distance := GREATEST(1, v_prof.radius_km * 1000);
                END IF;
            END IF;

            -- Calculate credits cost based on distance and category
            -- Simple model: base cost + distance factor
            v_cost := GREATEST(1, 2 + floor(v_distance / 5000)); -- min 2 credits, +1 per 5km

            -- Insert the match if not already exists
            INSERT INTO public.opportunity_matches (
                request_id, professional_profile_id, status,
                distance_meters, credits_cost, offered_at
            ) VALUES (
                v_request.id, v_prof.id, 'matched',
                v_distance, v_cost, now()
            )
            ON CONFLICT (request_id, professional_profile_id) DO NOTHING;

            v_inserted := v_inserted + 1;

            -- Batch limit: stop after processing enough matches
            EXIT WHEN v_inserted >= p_batch_size;
        END LOOP;

        EXIT WHEN v_inserted >= p_batch_size;
    END LOOP;

    RETURN v_inserted;
END;
$$;

-- Function: public.distribute_opportunities
-- Distributes offered matches to professionals who can receive them
-- Ensures no duplicates and respects existing unlocked contacts
CREATE OR REPLACE FUNCTION public.distribute_opportunities(
    p_professional_profile_id uuid,
    p_max_opportunities integer default 25
)
RETURNS table (
    match_id uuid,
    request_id uuid,
    category_id uuid,
    category_name text,
    city_name text,
    state_code char(2),
    description text,
    distance_meters integer,
    credits_cost integer,
    offered_at timestamptz
)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_prof_id uuid := p_professional_profile_id;
BEGIN
    RETURN QUERY
    SELECT m.id as match_id,
           r.id as request_id,
           r.category_id,
           c.name as category_name,
           city.name as city_name,
           city.state_code,
           r.description,
           m.distance_meters,
           m.credits_cost,
           m.offered_at
    FROM public.opportunity_matches m
    JOIN public.service_requests r ON r.id = m.request_id
    JOIN public.service_categories c ON c.id = r.category_id
    JOIN public.cities city ON city.id = r.city_id
    WHERE m.professional_profile_id = v_prof_id
      AND m.status = 'offered'
      AND r.status = 'open'
      AND (m.expires_at is null or m.expires_at > now())
      AND (r.expires_at is null or r.expires_at > now())
    ORDER BY m.offered_at desc
    LIMIT greatest(1, least(coalesce(p_max_opportunities, 25), 100));
END;
$$;

-- Function: public.calculate_professional_distance
-- Calculates distance between a professional's service area center and a request location
CREATE OR REPLACE FUNCTION public.calculate_professional_distance(
    p_professional_profile_id uuid,
    p_request_id uuid
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_prof_center extensions.geography;
    v_req_location extensions.geography;
    v_distance double precision;
BEGIN
    -- Get professional's service area center
    SELECT psa.center INTO v_prof_center
    FROM public.professional_service_areas psa
    WHERE psa.professional_profile_id = p_professional_profile_id
    AND psa.active = true
    LIMIT 1;

    IF v_prof_center IS NULL THEN
        RETURN 0;
    END IF;

    -- Get request location
    SELECT location INTO v_req_location
    FROM public.request_locations
    WHERE request_id = p_request_id;

    IF v_req_location IS NULL THEN
        RETURN 0;
    END IF;

    -- Calculate distance
    v_distance := ST_Distance(v_prof_center, v_req_location);

    RETURN floor(v_distance);
END;
$$;

-- Function: public.match_service_requests
-- Main matching function that generates matches between requests and professionals
-- Should be called periodically (e.g., via cron or scheduled job)
CREATE OR REPLACE FUNCTION public.match_service_requests(
    p_batch_size integer default 50,
    p_professional_filter uuid default null
)
RETURNS integer
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
    v_request record;
    v_matches integer := 0;
BEGIN
    -- If filtering by specific professional, only match requests that professional could match
    IF p_professional_filter IS NOT NULL THEN
        -- Generate matches only for requests compatible with the professional
        FOR v_request IN
            SELECT s.id, s.category_id, s.city_id, s.status
            FROM public.service_requests s
            WHERE s.status = 'open'
            AND EXISTS (
                SELECT 1 FROM public.professional_categories pc
                JOIN public.professional_details pd ON pc.professional_profile_id = pd.profile_id
                JOIN public.profiles p ON pd.profile_id = p.id
                WHERE pc.category_id = s.category_id
                AND p.id = p_professional_filter
                AND p.role = 'professional'
                AND p.status = 'active'
            )
        LOOP
            -- Check if this request already has an offered match for this professional
            -- (we'll create a new match if none exists)
            INSERT INTO public.opportunity_matches (
                request_id, professional_profile_id, status,
                distance_meters, credits_cost, offered_at
            )
            SELECT v_request.id, p_professional_filter, 'matched',
                   0, 2, now()  -- default values, will be recalculated
            WHERE NOT EXISTS (
                SELECT 1 FROM public.opportunity_matches m
                WHERE m.request_id = v_request.id
                AND m.professional_profile_id = p_professional_filter
                AND m.status IN ('offered', 'matched')
            );

            v_matches := v_matches + 1;
        END LOOP;
    ELSE
        -- Generate matches for all eligible requests
        FOR v_request IN
            SELECT s.id, s.category_id, s.city_id, s.status
            FROM public.service_requests s
            WHERE s.status = 'open'
            AND NOT EXISTS (
                SELECT 1 FROM public.opportunity_matches m
                WHERE m.request_id = s.id AND m.status = 'offered'
            )
        LOOP
            -- Find the best professional match for this request
            -- Use the generate_opportunity_matches logic internally
            INSERT INTO public.opportunity_matches (
                request_id, professional_profile_id, status,
                distance_meters, credits_cost, offered_at
            )
            SELECT v_request.id, pc.professional_profile_id, 'matched',
                   public.calculate_distance_meters(
                       (SELECT longitude from public.request_locations where request_id = v_request.id),
                       (SELECT latitude from public.request_locations where request_id = v_request.id)
                   ),
                   2, now()
            FROM public.professional_categories pc
            JOIN public.professional_details pd ON pc.professional_profile_id = pd.profile_id
            JOIN public.profiles p ON pd.profile_id = p.id
            WHERE pc.category_id = v_request.category_id
            AND p.id = pc.professional_profile_id
            AND p.role = 'professional'
            AND p.status = 'active'
            LIMIT 1
            ON CONFLICT (request_id, professional_profile_id) DO NOTHING;

            v_matches := v_matches + 1;
        END LOOP;
    END IF;

    RETURN v_matches;
END;
$$;

-- Grant execute permissions
GRANT EXECUTE ON public.generate_opportunity_matches TO authenticated;
GRANT EXECUTE ON public.distribute_opportunities TO authenticated;
GRANT EXECUTE ON public.match_service_requests TO authenticated;
GRANT EXECUTE ON public.calculate_professional_distance TO authenticated;