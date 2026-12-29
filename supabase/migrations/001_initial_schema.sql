-- =============================================================================
-- PROJECT 24 — SUPABASE POSTGRESQL INITIAL SCHEMA
-- Migration: 001_initial_schema.sql
--
-- IMPORTANT:
--   - Prepared locally in Phase 2. DO NOT run automatically.
--   - Review carefully before running in the Supabase SQL Editor (Phase 3).
--   - Designed for a fresh Supabase project (no existing user data to drop).
--   - Enforces strict Row Level Security (RLS) using auth.uid().
--   - Awards XP exclusively through trusted SECURITY DEFINER RPC functions.
-- =============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- =============================================================================
-- 1. APP CONFIGURATION (Configurable XP & Level Values)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.app_config (
    key TEXT PRIMARY KEY,
    int_value INTEGER NOT NULL,
    description TEXT,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

INSERT INTO public.app_config (key, int_value, description)
VALUES
    ('xp_small', 10, 'XP awarded for low-priority / small missions or side quests'),
    ('xp_normal', 20, 'XP awarded for medium-priority / normal missions'),
    ('xp_difficult', 40, 'XP awarded for high-priority / difficult missions'),
    ('xp_weekly_challenge', 100, 'XP awarded for completing a weekly challenge'),
    ('xp_per_level', 100, 'XP required per level step (Level = floor(total_xp / xp_per_level) + 1)')
ON CONFLICT (key) DO NOTHING;

-- =============================================================================
-- 2. PROFILES (Linked 1:1 with auth.users)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    display_name TEXT NOT NULL DEFAULT 'Traveler' CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
    avatar_url TEXT CHECK (avatar_url IS NULL OR char_length(avatar_url) <= 500),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 3. USER SETTINGS (Global Free Theme + Timezone + Notification Prefs)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_settings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    timezone TEXT NOT NULL DEFAULT 'UTC' CHECK (char_length(timezone) <= 100),
    preferred_theme TEXT NOT NULL DEFAULT 'dark' CHECK (preferred_theme IN ('dark', 'white', 'purple')),
    notification_preferences JSONB NOT NULL DEFAULT '{"daily_reminder": false, "recovery_mode_tips": true}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 4. MISSIONS (DayQuest Daily Missions & Side Quests)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.missions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
    description TEXT DEFAULT '' CHECK (char_length(description) <= 1000),
    mission_type TEXT NOT NULL DEFAULT 'daily' CHECK (mission_type IN ('daily', 'side_quest')),
    category TEXT NOT NULL DEFAULT 'personal' CHECK (category IN ('personal', 'study', 'work', 'health', 'household', 'finance', 'other')),
    priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high')),
    xp_value INTEGER NOT NULL DEFAULT 20 CHECK (xp_value > 0),
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'completed')),
    due_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    completed_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_missions_user_status ON public.missions(user_id, status);
CREATE INDEX IF NOT EXISTS idx_missions_user_type ON public.missions(user_id, mission_type);
CREATE INDEX IF NOT EXISTS idx_missions_user_due ON public.missions(user_id, due_at);

-- =============================================================================
-- 5. MISSION COMPLETIONS (Prevents Duplicate XP Awards)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.mission_completions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    mission_id UUID NOT NULL UNIQUE REFERENCES public.missions(id) ON DELETE CASCADE,
    xp_awarded INTEGER NOT NULL CHECK (xp_awarded > 0),
    completed_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_mission_completions_user ON public.mission_completions(user_id, completed_at DESC);

-- =============================================================================
-- 6. USER PROGRESS (XP, Level, Streak & Friendly Recovery Mode)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.user_progress (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
    total_xp INTEGER NOT NULL DEFAULT 0 CHECK (total_xp >= 0),
    current_level INTEGER NOT NULL DEFAULT 1 CHECK (current_level >= 1),
    current_streak INTEGER NOT NULL DEFAULT 0 CHECK (current_streak >= 0),
    longest_streak INTEGER NOT NULL DEFAULT 0 CHECK (longest_streak >= 0),
    last_activity_date DATE,
    recovery_active BOOLEAN NOT NULL DEFAULT false,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

-- =============================================================================
-- 7. WEEKLY CHALLENGES
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.weekly_challenges (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 120),
    description TEXT DEFAULT '' CHECK (char_length(description) <= 1000),
    target_count INTEGER NOT NULL DEFAULT 1 CHECK (target_count BETWEEN 1 AND 1000),
    current_count INTEGER NOT NULL DEFAULT 0 CHECK (current_count >= 0),
    starts_at DATE NOT NULL DEFAULT CURRENT_DATE,
    ends_at DATE NOT NULL DEFAULT (CURRENT_DATE + 6),
    status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'completed')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    completed_at TIMESTAMPTZ,
    CHECK (ends_at >= starts_at)
);

CREATE INDEX IF NOT EXISTS idx_weekly_challenges_user ON public.weekly_challenges(user_id, status);

-- =============================================================================
-- 8. XP TRANSACTIONS (Immutable Audit Ledger)
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.xp_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    mission_id UUID REFERENCES public.missions(id) ON DELETE SET NULL,
    challenge_id UUID REFERENCES public.weekly_challenges(id) ON DELETE SET NULL,
    amount INTEGER NOT NULL CHECK (amount > 0),
    reason TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now())
);

CREATE INDEX IF NOT EXISTS idx_xp_transactions_user ON public.xp_transactions(user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_unique_mission ON public.xp_transactions(mission_id) WHERE mission_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_xp_unique_challenge ON public.xp_transactions(challenge_id) WHERE challenge_id IS NOT NULL;

-- =============================================================================
-- 9. ACHIEVEMENTS & USER ACHIEVEMENTS
-- =============================================================================
CREATE TABLE IF NOT EXISTS public.achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    code TEXT NOT NULL UNIQUE,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    icon TEXT NOT NULL DEFAULT 'badge',
    xp_reward INTEGER NOT NULL DEFAULT 0 CHECK (xp_reward >= 0)
);

INSERT INTO public.achievements (code, name, description, icon, xp_reward)
VALUES
    ('first_mission', 'First Step', 'Complete your very first DayQuest mission.', 'spark', 0),
    ('five_missions', 'Momentum Builder', 'Complete 5 DayQuest missions.', 'flame', 0),
    ('twenty_five_missions', 'Consistent Finisher', 'Complete 25 DayQuest missions.', 'trophy', 0),
    ('side_quest_starter', 'Bonus Explorer', 'Complete your first Side Quest.', 'compass', 0),
    ('streak_3', '3-Day Rhythm', 'Show up 3 days in a row.', 'calendar', 0),
    ('streak_7', '7-Day Flow', 'Maintain a 7-day mission streak.', 'star', 0),
    ('weekly_champion', 'Week Winner', 'Complete a Weekly Challenge.', 'award', 0),
    ('level_5', 'Rising Questor', 'Reach Level 5 in DayQuest.', 'shield', 0)
ON CONFLICT (code) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.user_achievements (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    achievement_id UUID NOT NULL REFERENCES public.achievements(id) ON DELETE CASCADE,
    unlocked_at TIMESTAMPTZ NOT NULL DEFAULT timezone('utc', now()),
    UNIQUE (user_id, achievement_id)
);

CREATE INDEX IF NOT EXISTS idx_user_achievements_user ON public.user_achievements(user_id, unlocked_at DESC);

-- =============================================================================
-- 10. TRIGGERS (Timestamps, Server-Side XP Integrity, Auto-Onboarding)
-- =============================================================================

-- Keep updated_at current automatically
CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at := timezone('utc', now());
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_profiles_updated_at ON public.profiles;
CREATE TRIGGER trg_profiles_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_user_settings_updated_at ON public.user_settings;
CREATE TRIGGER trg_user_settings_updated_at
    BEFORE UPDATE ON public.user_settings
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_missions_updated_at ON public.missions;
CREATE TRIGGER trg_missions_updated_at
    BEFORE UPDATE ON public.missions
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

DROP TRIGGER IF EXISTS trg_weekly_challenges_updated_at ON public.weekly_challenges;
CREATE TRIGGER trg_weekly_challenges_updated_at
    BEFORE UPDATE ON public.weekly_challenges
    FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- Helper: read configurable integer value from app_config
CREATE OR REPLACE FUNCTION public.get_config_int(p_key TEXT, p_default INTEGER)
RETURNS INTEGER
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE((SELECT int_value FROM public.app_config WHERE key = p_key), p_default);
$$;

-- Enforce server-side XP value and prevent direct status tampering on missions
CREATE OR REPLACE FUNCTION public.enforce_mission_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_allow_complete TEXT := current_setting('app.allow_mission_complete', true);
BEGIN
    -- Prevent clients from directly marking a mission completed or un-completing it
    IF TG_OP = 'INSERT' THEN
        NEW.status := 'pending';
        NEW.completed_at := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'completed' AND NEW.status <> 'completed' THEN
            RAISE EXCEPTION 'Completed missions cannot be reverted to pending.';
        END IF;
        IF OLD.status = 'pending' AND NEW.status = 'completed' AND v_allow_complete IS DISTINCT FROM 'true' THEN
            RAISE EXCEPTION 'Use complete_mission() RPC to complete a mission.';
        END IF;
        IF OLD.status = 'completed' AND v_allow_complete IS DISTINCT FROM 'true' THEN
            RAISE EXCEPTION 'Completed missions cannot be edited.';
        END IF;
    END IF;

    -- Always derive XP value from server configuration (side quests = small XP)
    IF NEW.mission_type = 'side_quest' THEN
        NEW.xp_value := public.get_config_int('xp_small', 10);
    ELSIF NEW.priority = 'low' THEN
        NEW.xp_value := public.get_config_int('xp_small', 10);
    ELSIF NEW.priority = 'high' THEN
        NEW.xp_value := public.get_config_int('xp_difficult', 40);
    ELSE
        NEW.xp_value := public.get_config_int('xp_normal', 20);
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_missions_integrity ON public.missions;
CREATE TRIGGER trg_missions_integrity
    BEFORE INSERT OR UPDATE ON public.missions
    FOR EACH ROW EXECUTE FUNCTION public.enforce_mission_integrity();

-- Prevent direct status tampering on weekly_challenges
CREATE OR REPLACE FUNCTION public.enforce_challenge_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    v_allow_complete TEXT := current_setting('app.allow_challenge_complete', true);
BEGIN
    IF TG_OP = 'INSERT' THEN
        NEW.status := 'active';
        NEW.completed_at := NULL;
    ELSIF TG_OP = 'UPDATE' THEN
        IF OLD.status = 'completed' AND v_allow_complete IS DISTINCT FROM 'true' THEN
            RAISE EXCEPTION 'Completed challenges cannot be modified.';
        END IF;
        IF OLD.status = 'active' AND NEW.status = 'completed' AND v_allow_complete IS DISTINCT FROM 'true' THEN
            RAISE EXCEPTION 'Use complete_weekly_challenge() RPC to complete a challenge.';
        END IF;
    END IF;

    IF NEW.current_count > NEW.target_count THEN
        NEW.current_count := NEW.target_count;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_weekly_challenges_integrity ON public.weekly_challenges;
CREATE TRIGGER trg_weekly_challenges_integrity
    BEFORE INSERT OR UPDATE ON public.weekly_challenges
    FOR EACH ROW EXECUTE FUNCTION public.enforce_challenge_integrity();

-- Automatically initialize profile, settings, and progress when a user registers
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_name TEXT;
BEGIN
    v_name := COALESCE(
        NULLIF(trim(NEW.raw_user_meta_data ->> 'display_name'), ''),
        NULLIF(split_part(COALESCE(NEW.email, ''), '@', 1), ''),
        'Traveler'
    );

    INSERT INTO public.profiles (id, display_name)
    VALUES (NEW.id, left(v_name, 80))
    ON CONFLICT (id) DO NOTHING;

    INSERT INTO public.user_settings (user_id, preferred_theme)
    VALUES (NEW.id, 'dark')
    ON CONFLICT (user_id) DO NOTHING;

    INSERT INTO public.user_progress (user_id)
    VALUES (NEW.id)
    ON CONFLICT (user_id) DO NOTHING;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- =============================================================================
-- 11. TRUSTED RPC FUNCTIONS (Anti-Cheat XP, Streaks, Recovery Mode, Badges)
-- =============================================================================

-- Internal helper to unlock an achievement once
CREATE OR REPLACE FUNCTION public.try_unlock_achievement(p_user_id UUID, p_code TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_ach_id UUID;
    v_inserted INTEGER;
BEGIN
    SELECT id INTO v_ach_id FROM public.achievements WHERE code = p_code;
    IF v_ach_id IS NULL THEN
        RETURN false;
    END IF;

    INSERT INTO public.user_achievements (user_id, achievement_id)
    VALUES (p_user_id, v_ach_id)
    ON CONFLICT (user_id, achievement_id) DO NOTHING;

    GET DIAGNOSTICS v_inserted = ROW_COUNT;
    RETURN v_inserted > 0;
END;
$$;

-- Complete a mission or side quest atomically
CREATE OR REPLACE FUNCTION public.complete_mission(p_mission_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_mission public.missions%ROWTYPE;
    v_progress public.user_progress%ROWTYPE;
    v_tz TEXT;
    v_local_today DATE;
    v_xp_per_level INTEGER := public.get_config_int('xp_per_level', 100);
    v_new_total_xp INTEGER;
    v_new_level INTEGER;
    v_new_streak INTEGER;
    v_new_longest INTEGER;
    v_recovery BOOLEAN := false;
    v_completed_count INTEGER;
    v_unlocked TEXT[] := '{}';
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    -- Lock the mission row so concurrent double-clicks cannot award XP twice
    SELECT * INTO v_mission
    FROM public.missions
    WHERE id = p_mission_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Mission not found.';
    END IF;

    IF v_mission.status = 'completed' THEN
        RAISE EXCEPTION 'Mission is already completed.';
    END IF;

    -- Ensure user_progress exists
    INSERT INTO public.user_progress (user_id)
    VALUES (v_user_id)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_progress
    FROM public.user_progress
    WHERE user_id = v_user_id
    FOR UPDATE;

    -- Determine user's local calendar date from settings (fallback UTC)
    SELECT COALESCE(NULLIF(timezone, ''), 'UTC') INTO v_tz
    FROM public.user_settings
    WHERE user_id = v_user_id;

    BEGIN
        v_local_today := (timezone(COALESCE(v_tz, 'UTC'), now()))::date;
    EXCEPTION WHEN OTHERS THEN
        v_local_today := (timezone('UTC', now()))::date;
    END;

    -- Allow integrity trigger to accept completion inside this transaction only
    PERFORM set_config('app.allow_mission_complete', 'true', true);

    UPDATE public.missions
    SET status = 'completed',
        completed_at = timezone('utc', now())
    WHERE id = v_mission.id;

    -- Insert unique completion record (blocks duplicate XP even across races)
    INSERT INTO public.mission_completions (user_id, mission_id, xp_awarded)
    VALUES (v_user_id, v_mission.id, v_mission.xp_value);

    -- Record XP audit ledger entry
    INSERT INTO public.xp_transactions (user_id, mission_id, amount, reason)
    VALUES (
        v_user_id,
        v_mission.id,
        v_mission.xp_value,
        CASE WHEN v_mission.mission_type = 'side_quest' THEN 'Side Quest completed' ELSE 'Mission completed' END
    );

    -- Calculate gentle streak + Recovery Mode
    IF v_progress.last_activity_date IS NULL THEN
        v_new_streak := 1;
        v_recovery := false;
    ELSIF v_progress.last_activity_date = v_local_today THEN
        v_new_streak := GREATEST(v_progress.current_streak, 1);
        v_recovery := false;
    ELSIF v_progress.last_activity_date = (v_local_today - 1) THEN
        v_new_streak := v_progress.current_streak + 1;
        v_recovery := false;
    ELSE
        -- Missed one or more days: friendly restart into streak 1 (clear recovery flag on return)
        v_new_streak := 1;
        v_recovery := false;
    END IF;

    v_new_longest := GREATEST(v_progress.longest_streak, v_new_streak);
    v_new_total_xp := v_progress.total_xp + v_mission.xp_value;
    v_new_level := floor(v_new_total_xp::numeric / GREATEST(v_xp_per_level, 1))::integer + 1;

    UPDATE public.user_progress
    SET total_xp = v_new_total_xp,
        current_level = v_new_level,
        current_streak = v_new_streak,
        longest_streak = v_new_longest,
        last_activity_date = v_local_today,
        recovery_active = v_recovery,
        updated_at = timezone('utc', now())
    WHERE user_id = v_user_id;

    -- Evaluate achievements
    SELECT count(*) INTO v_completed_count
    FROM public.mission_completions
    WHERE user_id = v_user_id;

    IF v_completed_count >= 1 AND public.try_unlock_achievement(v_user_id, 'first_mission') THEN
        v_unlocked := array_append(v_unlocked, 'first_mission');
    END IF;
    IF v_completed_count >= 5 AND public.try_unlock_achievement(v_user_id, 'five_missions') THEN
        v_unlocked := array_append(v_unlocked, 'five_missions');
    END IF;
    IF v_completed_count >= 25 AND public.try_unlock_achievement(v_user_id, 'twenty_five_missions') THEN
        v_unlocked := array_append(v_unlocked, 'twenty_five_missions');
    END IF;
    IF v_mission.mission_type = 'side_quest' AND public.try_unlock_achievement(v_user_id, 'side_quest_starter') THEN
        v_unlocked := array_append(v_unlocked, 'side_quest_starter');
    END IF;
    IF v_new_streak >= 3 AND public.try_unlock_achievement(v_user_id, 'streak_3') THEN
        v_unlocked := array_append(v_unlocked, 'streak_3');
    END IF;
    IF v_new_streak >= 7 AND public.try_unlock_achievement(v_user_id, 'streak_7') THEN
        v_unlocked := array_append(v_unlocked, 'streak_7');
    END IF;
    IF v_new_level >= 5 AND public.try_unlock_achievement(v_user_id, 'level_5') THEN
        v_unlocked := array_append(v_unlocked, 'level_5');
    END IF;

    RETURN jsonb_build_object(
        'mission_id', v_mission.id,
        'xp_awarded', v_mission.xp_value,
        'total_xp', v_new_total_xp,
        'current_level', v_new_level,
        'current_streak', v_new_streak,
        'longest_streak', v_new_longest,
        'unlocked_achievements', to_jsonb(v_unlocked)
    );
END;
$$;

-- Complete a weekly challenge atomically
CREATE OR REPLACE FUNCTION public.complete_weekly_challenge(p_challenge_id UUID)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_user_id UUID := auth.uid();
    v_challenge public.weekly_challenges%ROWTYPE;
    v_progress public.user_progress%ROWTYPE;
    v_xp_reward INTEGER := public.get_config_int('xp_weekly_challenge', 100);
    v_xp_per_level INTEGER := public.get_config_int('xp_per_level', 100);
    v_new_total_xp INTEGER;
    v_new_level INTEGER;
    v_unlocked TEXT[] := '{}';
BEGIN
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required.';
    END IF;

    SELECT * INTO v_challenge
    FROM public.weekly_challenges
    WHERE id = p_challenge_id AND user_id = v_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Weekly challenge not found.';
    END IF;

    IF v_challenge.status = 'completed' THEN
        RAISE EXCEPTION 'Weekly challenge is already completed.';
    END IF;

    IF v_challenge.current_count < v_challenge.target_count THEN
        RAISE EXCEPTION 'Challenge target has not been reached yet.';
    END IF;

    PERFORM set_config('app.allow_challenge_complete', 'true', true);

    UPDATE public.weekly_challenges
    SET status = 'completed',
        completed_at = timezone('utc', now())
    WHERE id = v_challenge.id;

    INSERT INTO public.xp_transactions (user_id, challenge_id, amount, reason)
    VALUES (v_user_id, v_challenge.id, v_xp_reward, 'Weekly Challenge completed');

    INSERT INTO public.user_progress (user_id)
    VALUES (v_user_id)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_progress
    FROM public.user_progress
    WHERE user_id = v_user_id
    FOR UPDATE;

    v_new_total_xp := v_progress.total_xp + v_xp_reward;
    v_new_level := floor(v_new_total_xp::numeric / GREATEST(v_xp_per_level, 1))::integer + 1;

    UPDATE public.user_progress
    SET total_xp = v_new_total_xp,
        current_level = v_new_level,
        updated_at = timezone('utc', now())
    WHERE user_id = v_user_id;

    IF public.try_unlock_achievement(v_user_id, 'weekly_champion') THEN
        v_unlocked := array_append(v_unlocked, 'weekly_champion');
    END IF;
    IF v_new_level >= 5 AND public.try_unlock_achievement(v_user_id, 'level_5') THEN
        v_unlocked := array_append(v_unlocked, 'level_5');
    END IF;

    RETURN jsonb_build_object(
        'challenge_id', v_challenge.id,
        'xp_awarded', v_xp_reward,
        'total_xp', v_new_total_xp,
        'current_level', v_new_level,
        'unlocked_achievements', to_jsonb(v_unlocked)
    );
END;
$$;

-- Restrict RPC execution to authenticated users only (never anon/public)
REVOKE ALL ON FUNCTION public.get_config_int(TEXT, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.try_unlock_achievement(UUID, TEXT) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_mission(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.complete_weekly_challenge(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.complete_mission(UUID) TO authenticated;
GRANT EXECUTE ON FUNCTION public.complete_weekly_challenge(UUID) TO authenticated;

-- =============================================================================
-- 12. ROW LEVEL SECURITY (RLS) POLICIES — STRICT auth.uid() ISOLATION
-- =============================================================================
ALTER TABLE public.app_config ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.missions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.mission_completions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_progress ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weekly_challenges ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.xp_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.achievements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_achievements ENABLE ROW LEVEL SECURITY;

-- app_config: authenticated read-only
DROP POLICY IF EXISTS "Authenticated users read app_config" ON public.app_config;
CREATE POLICY "Authenticated users read app_config"
    ON public.app_config FOR SELECT
    TO authenticated
    USING (true);

-- profiles: owner read/insert/update only
DROP POLICY IF EXISTS "Users view own profile" ON public.profiles;
CREATE POLICY "Users view own profile"
    ON public.profiles FOR SELECT
    TO authenticated
    USING (auth.uid() = id);

DROP POLICY IF EXISTS "Users insert own profile" ON public.profiles;
CREATE POLICY "Users insert own profile"
    ON public.profiles FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = id);

DROP POLICY IF EXISTS "Users update own profile" ON public.profiles;
CREATE POLICY "Users update own profile"
    ON public.profiles FOR UPDATE
    TO authenticated
    USING (auth.uid() = id)
    WITH CHECK (auth.uid() = id);

-- user_settings: owner CRUD only
DROP POLICY IF EXISTS "Users view own settings" ON public.user_settings;
CREATE POLICY "Users view own settings"
    ON public.user_settings FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own settings" ON public.user_settings;
CREATE POLICY "Users insert own settings"
    ON public.user_settings FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own settings" ON public.user_settings;
CREATE POLICY "Users update own settings"
    ON public.user_settings FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

-- missions: owner CRUD only (status/XP protected by trigger + RPC)
DROP POLICY IF EXISTS "Users view own missions" ON public.missions;
CREATE POLICY "Users view own missions"
    ON public.missions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own missions" ON public.missions;
CREATE POLICY "Users insert own missions"
    ON public.missions FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own missions" ON public.missions;
CREATE POLICY "Users update own missions"
    ON public.missions FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own missions" ON public.missions;
CREATE POLICY "Users delete own missions"
    ON public.missions FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- mission_completions: read-only for owner (inserts via RPC only)
DROP POLICY IF EXISTS "Users view own mission completions" ON public.mission_completions;
CREATE POLICY "Users view own mission completions"
    ON public.mission_completions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- user_progress: read-only for owner (updates via RPC only)
DROP POLICY IF EXISTS "Users view own progress" ON public.user_progress;
CREATE POLICY "Users view own progress"
    ON public.user_progress FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- weekly_challenges: owner CRUD only (completion XP via RPC only)
DROP POLICY IF EXISTS "Users view own challenges" ON public.weekly_challenges;
CREATE POLICY "Users view own challenges"
    ON public.weekly_challenges FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users insert own challenges" ON public.weekly_challenges;
CREATE POLICY "Users insert own challenges"
    ON public.weekly_challenges FOR INSERT
    TO authenticated
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users update own challenges" ON public.weekly_challenges;
CREATE POLICY "Users update own challenges"
    ON public.weekly_challenges FOR UPDATE
    TO authenticated
    USING (auth.uid() = user_id)
    WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "Users delete own challenges" ON public.weekly_challenges;
CREATE POLICY "Users delete own challenges"
    ON public.weekly_challenges FOR DELETE
    TO authenticated
    USING (auth.uid() = user_id);

-- xp_transactions: read-only for owner (inserts via RPC only)
DROP POLICY IF EXISTS "Users view own xp transactions" ON public.xp_transactions;
CREATE POLICY "Users view own xp transactions"
    ON public.xp_transactions FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);

-- achievements: authenticated read-only catalog
DROP POLICY IF EXISTS "Authenticated users read achievements" ON public.achievements;
CREATE POLICY "Authenticated users read achievements"
    ON public.achievements FOR SELECT
    TO authenticated
    USING (true);

-- user_achievements: read-only for owner (inserts via RPC only)
DROP POLICY IF EXISTS "Users view own achievements" ON public.user_achievements;
CREATE POLICY "Users view own achievements"
    ON public.user_achievements FOR SELECT
    TO authenticated
    USING (auth.uid() = user_id);
