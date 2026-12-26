-- =============================================================================
-- Super Admin · the team who can sign in (1 Dec 2026)
--
-- Super admins are added from the Team page through the admin-team Edge Function (service role, after requireSuperAdmin), which also
-- creates their sign-in. These columns record who added whom and when someone last opened the panel. RLS stays as in the base migration:
-- a signed-in person reads only their own row; nobody writes from the browser. Safe to run more than once.
-- =============================================================================

ALTER TABLE public.super_admins ADD COLUMN IF NOT EXISTS added_by TEXT;
ALTER TABLE public.super_admins ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ;
ALTER TABLE public.super_admins ADD COLUMN IF NOT EXISTS must_change_password BOOLEAN NOT NULL DEFAULT FALSE;

-- Emails are kept lowercase so the allowlist check (email = auth.email()) always matches.
CREATE OR REPLACE FUNCTION public.super_admins_lower_email() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN NEW.email := lower(trim(NEW.email)); RETURN NEW; END $$;
DROP TRIGGER IF EXISTS trg_super_admins_lower_email ON public.super_admins;
CREATE TRIGGER trg_super_admins_lower_email BEFORE INSERT OR UPDATE OF email ON public.super_admins FOR EACH ROW EXECUTE FUNCTION public.super_admins_lower_email();

-- The last active super admin can never be switched off, so the panel can't lock everyone out.
CREATE OR REPLACE FUNCTION public.super_admins_keep_one() RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
  IF (TG_OP = 'DELETE' AND OLD.is_active) OR (TG_OP = 'UPDATE' AND OLD.is_active AND NOT NEW.is_active) THEN
    IF NOT EXISTS (SELECT 1 FROM public.super_admins WHERE is_active AND id <> OLD.id) THEN
      RAISE EXCEPTION 'At least one super admin must stay switched on.' USING ERRCODE = 'P0001';
    END IF;
  END IF;
  RETURN COALESCE(NEW, OLD);
END $$;
DROP TRIGGER IF EXISTS trg_super_admins_keep_one ON public.super_admins;
CREATE TRIGGER trg_super_admins_keep_one BEFORE UPDATE OR DELETE ON public.super_admins FOR EACH ROW EXECUTE FUNCTION public.super_admins_keep_one();

REVOKE ALL ON FUNCTION public.super_admins_lower_email(), public.super_admins_keep_one() FROM PUBLIC, anon, authenticated;
