CREATE TABLE IF NOT EXISTS "project_links" (
  "id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
  "project_id" uuid NOT NULL,
  "added_by_user_id" uuid,
  "title" varchar(200) NOT NULL,
  "url" text NOT NULL,
  "client_visible" boolean DEFAULT true NOT NULL,
  "created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "project_links" ADD CONSTRAINT "project_links_project_id_projects_id_fk"
    FOREIGN KEY ("project_id") REFERENCES "public"."projects"("id") ON DELETE cascade;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
DO $$ BEGIN
  ALTER TABLE "project_links" ADD CONSTRAINT "project_links_added_by_user_id_users_id_fk"
    FOREIGN KEY ("added_by_user_id") REFERENCES "public"."users"("id") ON DELETE set null;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS "project_links_project_idx" ON "project_links" USING btree ("project_id");
