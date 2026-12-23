# Deployment and operations

How the site gets to the server, what the server needs, and how to check its memory.

## How a deploy works

Everything runs from `.github/workflows/ci.yml` on a merge to `main`:

1. **`test` job** (GitHub's runner):
   - type check
   - API tests
   - `npm run build`
   - functional e2e tests against that build
   - uploads `build/` as an artifact
2. **`deploy` job** (only if `test` passed):
   1. Deploy jobs run one at a time. A run skips deployment if the server is already on a newer commit.
   2. Downloads the tested artifact and uploads it to `build.incoming/` on EC2.
   3. Fast-forwards to the exact tested commit, loads the Node version from `.nvmrc` and installs production dependencies with `npm ci --omit=dev`. If selecting Node or installing fails, the server restores the previous commit and dependencies and keeps the live build.
   4. Checks for pending migrations. If any are pending, it stops PM2 and backs up each affected database before applying its migrations. The first deploy with migrations records the five baselines and creates any missing tables.
   5. Moves the live build to `build.previous/` and moves the staged build into place. Starts PM2 fresh from `ecosystem.config.js` to apply the release's settings, saves the process list and checks `/api/health`.
   6. Warns if `main` has advanced. If GitHub cancelled that newer commit's waiting deploy, rerun it.

On failure, the deploy stops the app, restores the databases changed by its migrations from the matching backups in reverse module order, then restarts the previous release with its matching build. The restore discards writes made to those databases between the migration and the rollback. If a database restore fails, the deploy leaves the app stopped. See [Restoring a database after a failed migration](#restoring-a-database-after-a-failed-migration).

The server needs `pg_dump`, `pg_restore` and `psql` from PostgreSQL 18 to match the production server. Run the tools with `--version` as `ubuntu` and install `postgresql-client-18` if needed. Deploys keep the newest five dumps per module in `~/deploy-backups/` and write the current deploy's backup and migration records to `manifest.json` in that directory.

**Never run `npm run build` on the server.** It doesn't have the memory, and it doesn't have the dev dependencies either.

GitHub secrets the deploy needs: `EC2_HOST`, `EC2_USER`, `EC2_SSH_KEY`, `EC2_PROJECT_PATH`.

## The server

- **Instance:** an EC2 t2.nano running Ubuntu 26.04 LTS, with 512 MB of RAM. See [Upgrading Ubuntu](#upgrading-ubuntu).
- **Postgres:** Ubuntu's PostgreSQL 18 on the same instance, port 5432, holding every database in `.env`.
- **Boot:** the instance always boots with an initramfs. The cloud image's initrdless boot (`GRUB_FORCE_PARTUUID`) is commented out in `/etc/default/grub.d/40-force-partuuid.cfg`, because on this instance it ran out of memory and hung instead of falling back. Keep it commented out.
- **Node:** installed with nvm under `ubuntu`. The version is in `.nvmrc` (24); the deploy sources nvm and runs `nvm use`, because SSH sessions don't load nvm on their own. See [Upgrading Node](#upgrading-node).
- **Process manager:** PM2, running as `ubuntu`, configured by `ecosystem.config.js`:
  - heap capped at 192 MB
  - heap snapshots on `SIGUSR2`
  - restart if memory passes 300 MB
  - 12 seconds for a graceful shutdown
  - timestamped logs
- **Ports:** Caddy on 80 and 443; the app on `127.0.0.1:3000`, reachable only from the server itself. See [Caddy](#caddy).
- **`.env` in the project folder:**
  - `NODE_ENV=production` so destructive seed scripts refuse to run
  - `DATABASE_URL`, `FITNESS_DATABASE_URL`, `SCENTS_DATABASE_URL`, `AUTH_DATABASE_URL`, `CW_DATABASE_URL`
  - `JWT_SECRET`
  - `STRIPE_KEY`, `PROD_STRIPE_KEY`
  - `CW_SHOWCASE_USERNAME` (optional). Set it to the account that opted to share its CW practice summaries, then restart the app. Without it, or until the account has completed practices, the showcase is hidden.
  - `ADMIN_TOKEN` (optional; enables `/api/metrics`)
  - `METRICS_INTERVAL_MS` (optional)

## Caddy

Caddy holds ports 80 and 443 and passes requests to the app on `127.0.0.1:3000`. It redirects HTTP to HTTPS and `www` to `pelnik.dev`, compresses responses, holds requests for up to 10 seconds while the app restarts, and then answers with a 503 page.

- **Config:** the server's `/etc/caddy/Caddyfile` isn't in git, because this repo is public. It holds the global options and imports every site:

  ```caddyfile
  {
  	# Optional: an address for Let's Encrypt notices. Never commit it to the public repo.
  	# email you@example.com
  }
  import /etc/caddy/sites/*.caddy
  ```

  This site's part is `deploy/caddy/personalsite.caddy`, copied to `/etc/caddy/sites/`.
- **Installing:** from Caddy's own apt repository (caddyserver.com/docs/install), because Ubuntu's package can lag behind. It runs as the `caddy` systemd service.
- **Certificates:** Caddy gets them from Let's Encrypt and renews them with about a third of their lifetime left. Nothing needs restarting afterwards.
- **Checking renewals:** `.github/workflows/cert-expiry.yml` checks the live certificate every Monday. It opens an issue if renewal looks stuck, and fails if it can't read the certificate at all. On the server:

  ```bash
  systemctl status caddy
  journalctl -u caddy --since '7 days ago' | grep -i -E 'certificate|acme'
  ```

### Updating the Caddy config

`deploy/caddy/personalsite.caddy` is this site's part of the config. Deploys don't install it, but they show a warning when it differs from the server's copy. After changing it, run on the server, from the project folder:

```bash
sudo cp deploy/caddy/personalsite.caddy /etc/caddy/sites/ && sudo systemctl reload caddy
```

A failed reload keeps the old config; check with `systemctl status caddy`.

### Moving to Caddy

Done (#132). Node used to serve HTTPS itself, with certificates from certbot.

Clean up what that left on the server once the release that removed it has deployed. Run as `ubuntu`, from the project folder:

1. Remove `HTTP_HOST`, `HTTP_PORT` and `HTTPS_PORT` from `.env`; the first two now match the defaults, and the third isn't used. Then run `source ~/.nvm/nvm.sh && pm2 restart personalsite && npm run health:check`.
2. `sudo apt purge certbot && sudo rm -rf /etc/letsencrypt/renewal-hooks/deploy/personalsite.sh /var/www/certbot`
3. Delete `Keys/` from the project folder.
4. `sudo setcap -r "$(readlink -f "$(nvm which 24)")"`

After step 1, rolling back by hand to a commit from before that release needs the three `.env` lines again. That code listens on ports 80 and 443 by default, which Caddy holds:

```bash
HTTP_HOST=127.0.0.1
HTTP_PORT=3000
HTTPS_PORT=off
```

## One-time setup

Before merging the shared auth API (Part 1 of #57), create the `auth` database on the same Postgres host as the other databases and add `AUTH_DATABASE_URL` to the server's `.env`. The new pool is included in `/api/health`, so the deploy health check requires this setup. The deploy creates its tables (`npm run migrate`, see #88). Once site registration is available, use `npm run auth:make-admin -- <username>` to grant site admin access.

Before merging Part 1 of #81, create the `cw` database on the production Postgres host and add `CW_DATABASE_URL` to `.env`. The new pool participates in `/api/health`. The deploy creates its tables (`npm run migrate`, see #88).

Part 1 of #125 adds the auth migration `002-token-version`. The deploy applies it before starting the release. For existing local databases, use `npm run migrate` with local database URLs.

Part 2 adds the auth migration `003-password-resets`. The deploy applies it before starting the release.

If your account needs admin access, run `npm run auth:make-admin -- <username>` on the server.

Find admin actions with `pm2 logs personalsite --lines 2000 --nostream | grep '"type":"admin"'`.

Historical setup for Part 4 of #99. The CW baseline now adds `start_delay` when needed. This was the manual command:

```bash
psql "$CW_DATABASE_URL" -c 'ALTER TABLE cw_profiles ADD COLUMN IF NOT EXISTS start_delay SMALLINT NOT NULL DEFAULT 2'
```

For local development, run `npm run seed:cw` once to add the column. Test and e2e databases get it during setup.

Use the `seed:*` scripts for local development and tests. All except `seed:cw` refuse to run with `NODE_ENV=production`, which the server's `.env` sets. Change production schemas through migrations. If rebuilding auth is ever necessary, plan the account reset and rotate `JWT_SECRET` to invalidate existing tokens.

### Removing production seed accounts

After the seed guard deploys and before the shared-account demo migrations in #90, set `NODE_ENV=production` in the server's `.env`. Load the database URLs and list any fixture accounts as `ubuntu`, from the project directory:

```bash
set -a
. ./.env
set +a
printf '%s\n' "$CW_SHOWCASE_USERNAME"
psql "$AUTH_DATABASE_URL" -c "SELECT id, username, is_admin, created_at FROM accounts WHERE username IN ('albert', 'sandra', 'glamgal')"
```

If the showcase username is one of those three names, stop and pick another account before deleting the fixtures. If the query lists fixture accounts, delete their CW profiles and then the accounts. CW sessions cascade when their profiles are deleted.

```bash
IDS=$(psql "$AUTH_DATABASE_URL" -Atc "SELECT string_agg(id::text, ',') FROM accounts WHERE username IN ('albert', 'sandra', 'glamgal')")
if [[ -n "$IDS" ]]; then
  psql "$CW_DATABASE_URL" -v ON_ERROR_STOP=1 -c "DELETE FROM cw_profiles WHERE id IN ($IDS)" &&
    psql "$AUTH_DATABASE_URL" -v ON_ERROR_STOP=1 -c "DELETE FROM accounts WHERE username IN ('albert', 'sandra', 'glamgal')"
fi
npm run seed:auth # should refuse and exit 1
```

Tokens for the deleted accounts stop working. PM2 already starts the app with `NODE_ENV=production`, so setting that variable in `.env` needs no restart.

### Server configuration

Run these once on the server, as `ubuntu`, with nvm loaded (`source ~/.nvm/nvm.sh`).

1. **`node_modules` must belong to `ubuntu`, or `npm ci` fails.** If `ls -ld node_modules` shows `root`, run `sudo chown -R ubuntu:ubuntu node_modules`.
2. **Log rotation.** PM2 logs grow forever without it:

   ```bash
   pm2 install pm2-logrotate
   pm2 set pm2-logrotate:max_size 10M
   pm2 set pm2-logrotate:retain 14   # about 2 weeks of metrics history
   ```

3. **Start on boot.** Run `pm2 startup` and follow the command it prints. The deploy's `pm2 save` then keeps the process list up to date.
4. **Swap.** `free -h` should show some. If it shows `Swap: 0B`, add 1 GB, so a memory spike slows the box down instead of getting a process killed:

   ```bash
   sudo fallocate -l 1G /swapfile && sudo chmod 600 /swapfile
   sudo mkswap /swapfile && sudo swapon /swapfile
   echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
   ```

5. **Optional: `ADMIN_TOKEN`** in `.env`, to use `/api/metrics`. Generate one with `openssl rand -hex 32`.

## Upgrading Node

Do this on the server **before** merging a change to `.nvmrc`. The deploy only runs `nvm use`; it never installs Node. Run as `ubuntu`, replacing `24` with the new version:

```bash
source ~/.nvm/nvm.sh
nvm install 24
nvm use 24
nvm alias default 24         # new shells (manual pm2 commands, pm2 startup) use it too
npm install -g pm2           # global packages are per Node version

# Restart PM2's daemon under the new Node; it brings the saved processes
# back. (The app itself runs on the Node that ran `pm2 start`, set by
# `interpreter` in ecosystem.config.js, so it follows .nvmrc on each deploy.)
pm2 update
pm2 describe personalsite | grep -i "node.js version"   # should show the new version
npm run health:check         # from the project folder

# Point the boot script at the new Node: run unstartup and startup,
# run the sudo command each one prints, then save.
pm2 unstartup
pm2 startup
pm2 save
```

Then merge the `.nvmrc` change. Deploys run `nvm use`, which now finds the new version.

**To roll back:** run `nvm use <old version> && nvm alias default <old version> && pm2 update`, revert `.nvmrc`, and redo the `pm2 unstartup` and `pm2 startup` steps.

## Upgrading Ubuntu

Release upgrades go one LTS at a time (for example 24.04 → 26.04), and each one can take the site down, so plan for downtime.

1. **Take an EBS snapshot** of the root volume in the AWS console. This is the only full rollback. Also copy a database dump to your laptop: `ssh <server> 'cd /tmp && sudo -u postgres pg_dumpall | gzip' > pg_dumpall.sql.gz`.
2. **Install the current release's updates and reboot first:** `sudo apt-get update && sudo apt-get full-upgrade`, then `sudo reboot`.
3. **Run the upgrade as a system unit, not in tmux or screen:**

   ```bash
   sudo systemd-run --unit=release-upgrade \
     bash -c 'DEBIAN_FRONTEND=noninteractive do-release-upgrade -f DistUpgradeViewNonInteractive > /root/release-upgrade.log 2>&1'
   systemctl status release-upgrade   # running while active; once it's gone ("could not be found") or failed, it's finished: check the log
   ```

   The upgrade restarts logind and the user manager, which kills a tmux session running as `ubuntu`, and the upgrader with it. SSH also refuses connections for a while partway through, while sshd is replaced.
4. **Before rebooting:** `sudo dpkg --audit` should print nothing. Check that `GRUB_FORCE_PARTUUID` is still commented out (see [The server](#the-server)) and that `/boot/grub/grub.cfg` has an `initrd` line for the new kernel. Then `sudo reboot` and wait for SSH to come back. The first boot on a new kernel is the risky one, so allow extra time.
5. **After the reboot, move the databases to the new Postgres.** The upgrade installs the new version beside the old one but leaves the data in the old cluster:

   ```bash
   source ~/.nvm/nvm.sh && pm2 stop personalsite
   pg_lsclusters                            # an empty new cluster? drop it: sudo pg_dropcluster <new> main --stop
   sudo pg_upgradecluster <old> main        # the new cluster takes port 5432; .env doesn't change
   pm2 start personalsite && npm run health:check   # from the project folder
   ```

   Once the site is healthy, remove the old cluster (`sudo pg_dropcluster <old> main`) and its `postgresql-<old>` packages.
6. **Turn third-party apt sources back on.** The upgrade disables them (Docker's, in `/etc/apt/sources.list.d/docker.list`); change the suite to the new release's codename.

A big upgrade can use up a gp2 volume's I/O burst balance, which slows the rest of the upgrade down. gp3 volumes don't have a burst balance.

## Checking memory

[Diagnostics](https://pelnik.dev/diagnostics) shows current memory, disk usage and deployed commits.

### Is something leaking?

`server.js` logs one JSON line every 5 minutes with memory, event-loop delay and database pool stats. Summarize them on the server:

```bash
cd <project folder>
node scripts/memory-report.js ~/.pm2/logs/personalsite-out.log          # per hour
node scripts/memory-report.js --daily ~/.pm2/logs/personalsite-out*.log  # per day, including rotated logs
```

**Watch the `heap floor` column,** the lowest heap use in each period, which is roughly what survives garbage collection.

- **A flat floor is healthy,** even if `heap peak` swings around.
- **A floor that climbs day after day is a leak.**
- **`rss peak` rising while the heap floor stays flat** points outside the JavaScript heap: native memory, or buffers.
- **A count in `restarts`** means the process restarted. If that happens on a regular cycle, `max_memory_restart` may be what's catching a leak.

Other quick checks:

```bash
pm2 monit                     # live memory and CPU
pm2 describe personalsite     # restart count, uptime, memory
npm run health:check          # every database reachable? (from the project folder)
curl -s -H "Authorization: Bearer $ADMIN_TOKEN" https://pelnik.dev/api/metrics   # current snapshot
```

### Finding what's leaking

Compare two heap snapshots taken a few hours apart:

1. **Take the first one:** `kill -USR2 $(pm2 pid personalsite)`. It writes a `Heap.*.heapsnapshot` file to the project folder (git ignores it).
2. **Wait** a few hours, ideally while the heap floor climbs, then take a second one the same way.
3. **Copy both to your laptop** (`scp ubuntu@<host>:<project folder>/Heap.*.heapsnapshot .`), then **delete them from the server**. Each one is tens of MB.
4. **Compare them in Chrome:**
   - Open DevTools → **Memory** → **Load** both files.
   - Select the second, switch the view to **Comparison** against the first, and sort by **Size Delta**.
   - Whatever grew the most is the leak. Expand it to see what keeps it alive (**Retainers**).

**Taking a snapshot needs roughly as much free memory again as the heap uses,** and PM2 restarts the app if RSS passes 300 MB (`max_memory_restart`), which would cut the snapshot off and clear the leaked state. Check `pm2 describe personalsite` first: only take one if memory + heapUsed stays well under 300 MB (in practice, heapUsed under about 80 MB). If it's higher, skip the snapshot, or temporarily raise `max_memory_restart` in `ecosystem.config.js` and run `pm2 delete personalsite && pm2 start ecosystem.config.js` first.

## Rollback

- **Normal rollback:** revert the merge commit on `main`. CI deploys the revert as a newer commit with its matching build and dependencies. Rerunning an older commit skips deployment.
- **If the server is down and a deploy can't run,** SSH in and start it the old way:

  ```bash
  source ~/.nvm/nvm.sh && cd <project folder>
  pm2 delete personalsite; pm2 start "npm run prod" --name personalsite && pm2 save
  ```

## Restoring a database after a failed migration

If automatic recovery fails, keep the app stopped. Inspect `~/deploy-backups/manifest.json` for the failed deploy and correct the reported error before retrying. Retrying the deployment replaces that manifest, so recover the databases before starting another deploy. Run as `ubuntu` in the project directory while it still contains the failed release's restore script:

```bash
pm2 stop personalsite
NODE_ENV=production npm run restore-backups -- ~/deploy-backups/manifest.json
```

The restore replaces each affected database's `public` schema in one transaction using the pre-migration dump. An error stops recovery at that database and reports which databases were restored. Troubleshoot the failed restore before starting the previous app.

After the databases are restored, revert on `main` to deploy the matching code and build. For manual recovery, check out the previous commit, reinstall its production dependencies, and use its matching build before starting PM2. If the failed deploy reached the build swap, that build is in `build.previous/`. If it failed before the swap, the previous build is still in `build/`.
