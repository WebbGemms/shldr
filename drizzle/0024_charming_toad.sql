CREATE TYPE "public"."trip_type" AS ENUM('personal', 'work');--> statement-breakpoint
CREATE TABLE "pending_email_imports" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"token" text NOT NULL,
	"sender_email" varchar(255) NOT NULL,
	"payload" jsonb NOT NULL,
	"candidate_account_ids" uuid[] NOT NULL,
	"consumed" boolean DEFAULT false NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "pending_email_imports_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "reservation_emails" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"account_id" uuid NOT NULL,
	"user_id" text NOT NULL,
	"email" varchar(255) NOT NULL,
	"trip_type" "trip_type" DEFAULT 'personal' NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	CONSTRAINT "reservation_emails_account_email_unique" UNIQUE("account_id","email")
);
--> statement-breakpoint
ALTER TABLE "trips" ADD COLUMN "type" "trip_type" DEFAULT 'personal' NOT NULL;--> statement-breakpoint
ALTER TABLE "reservation_emails" ADD CONSTRAINT "reservation_emails_account_id_accounts_id_fk" FOREIGN KEY ("account_id") REFERENCES "public"."accounts"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservation_emails" ADD CONSTRAINT "reservation_emails_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "pending_email_imports_token_idx" ON "pending_email_imports" USING btree ("token");--> statement-breakpoint
CREATE INDEX "pending_email_imports_expires_at_idx" ON "pending_email_imports" USING btree ("expires_at");--> statement-breakpoint
CREATE INDEX "reservation_emails_email_idx" ON "reservation_emails" USING btree ("email");--> statement-breakpoint
CREATE INDEX "reservation_emails_user_id_idx" ON "reservation_emails" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "trips_type_idx" ON "trips" USING btree ("type");