-- Models are now always active; unavailable models are deactivated by the provider sync.
UPDATE "models" SET "isActive" = true;
