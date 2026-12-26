-- =============================================================================
-- Super Admin · only the team can ever have a sign-in (1 Dec 2026)
--
-- Even if "Allow new users to sign up" is left on in Supabase Auth, a new sign-in is refused unless its email is already on the
-- super_admins list. The Team page (admin-team) adds the list row first, then creates the sign-in. Safe to run more than once.
-- =============================================================================

CREATE OR REPLACE FUNCTION public.block_unlisted_sign_up() RETURNS TRIGGER LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM public.super_admins WHERE email = lower(trim(NEW.email))) THEN
    RAISE EXCEPTION 'Sign-up is closed. Ask a debbit super admin to add you.' USING ERRCODE = 'P0001';
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS trg_block_unlisted_sign_up ON auth.users;
CREATE TRIGGER trg_block_unlisted_sign_up BEFORE INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.block_unlisted_sign_up();
REVOKE ALL ON FUNCTION public.block_unlisted_sign_up() FROM PUBLIC, anon, authenticated;
