-- Contact and social links the owner adds from the store settings: [{ kind, label, url }].
ALTER TABLE "StoreSettings" ADD COLUMN "socialLinks" JSONB NOT NULL DEFAULT '[]';
