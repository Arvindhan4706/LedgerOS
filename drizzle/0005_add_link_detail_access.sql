ALTER TABLE "project_links"
  ADD COLUMN IF NOT EXISTS "client_details_visible" boolean DEFAULT false NOT NULL;
