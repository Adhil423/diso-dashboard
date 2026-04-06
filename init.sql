-- Run this entirely in the Supabase SQL Editor

-- 1. CLEANUP (Run cautiously if you don't mind dropping existing demo tables)
DROP TABLE IF EXISTS public.messages CASCADE;
DROP TABLE IF EXISTS public.alerts CASCADE;
DROP TABLE IF EXISTS public.locations CASCADE;
DROP TABLE IF EXISTS public.users CASCADE;

-- 2. CREATE USERS TABLE (For Teams & Admins)
CREATE TABLE public.users (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    username TEXT UNIQUE NOT NULL,
    password TEXT NOT NULL, -- Storing plain text strictly for rapid prototyping
    name TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'team',  -- 'admin' or 'team'
    status TEXT NOT NULL DEFAULT 'Offline',
    created_at TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- Insert Default Admin
INSERT INTO public.users (username, password, name, role, status)
VALUES ('admin', 'Disomanager', 'HQ Admin', 'admin', 'Active');

-- 3. CREATE LOCATIONS TABLE (Live team tracking)
CREATE TABLE public.locations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID REFERENCES public.users(id) ON DELETE CASCADE,
    latitude DOUBLE PRECISION NOT NULL,
    longitude DOUBLE PRECISION NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 4. CREATE ALERTS TABLE (For Citizen Reports)
CREATE TABLE public.alerts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    citizen_name TEXT,
    citizen_phone TEXT,
    latitude DOUBLE PRECISION,
    longitude DOUBLE PRECISION,
    message TEXT NOT NULL,
    image_url TEXT,
    status TEXT NOT NULL DEFAULT 'active',
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 5. CREATE MESSAGES TABLE (For Admin-Team Comms)
CREATE TABLE public.messages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    sender_name TEXT NOT NULL,
    message TEXT NOT NULL,
    timestamp TIMESTAMP WITH TIME ZONE DEFAULT NOW()
);

-- 6. ENABLE REALTIME PUBLISHING (CRITICAL)
-- Note: Supabase UI sometimes requires you to toggle "Realtime" manually on the tables too.
ALTER PUBLICATION supabase_realtime ADD TABLE public.users;
ALTER PUBLICATION supabase_realtime ADD TABLE public.locations;
ALTER PUBLICATION supabase_realtime ADD TABLE public.alerts;
ALTER PUBLICATION supabase_realtime ADD TABLE public.messages;

-- 7. NEW: V3 ARCHITECTURE UPGRADE
-- Adds Dispatch Routing support directly to your alerts!
ALTER TABLE public.alerts ADD COLUMN IF NOT EXISTS assigned_team_name TEXT;

-- 8. NEW: V4 MULTIMEDIA CHAT UPGRADE
ALTER TABLE public.messages ADD COLUMN IF NOT EXISTS media_url TEXT;
