all:
	@echo no defaults
	@echo "make local | dev | demo | prod" creates the site\'s SQLite database \(local, dev, demo: replaced with test data\)

# the env files: the laptop's ../sites; on the VM server/utils/build passes the site's conf/
ENVDIR ?= ../sites

# sqlite/site_db.sh: the database at SITE_DB of the site's env
local dev demo prod:
	dotenvx run -f $(ENVDIR)/.env.$@ -f $(ENVDIR)/.env.common -- sqlite/site_db.sh $@
