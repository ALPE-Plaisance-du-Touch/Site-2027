-- An address typed in « Ma famille » yields to the same address held by another family until its owner signs in.
ALTER TABLE "guardian" ADD COLUMN "emailUnverified" BOOLEAN NOT NULL DEFAULT false;
