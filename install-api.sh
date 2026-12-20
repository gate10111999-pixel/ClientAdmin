#!/bin/bash
set -euo pipefail
src="$(cd "$(dirname "$0")" && pwd)/backend"
cd "${1:?Pass the folder containing Laravel artisan}"
test -f artisan && test -f routes/web.php || { echo 'Select your Laravel project folder.'; exit 1; }
test -f app/Services/GateflowTenant.php && grep -q 'access_version' app/Http/Controllers/Api/GateflowClientSessionController.php || { echo 'Requires the existing multi-database Onboarding and Access session controller. Do not install over the standalone login demo.'; exit 1; }
if grep -q '?>' routes/web.php; then echo 'Install manually using README.md (closing PHP tag found).'; exit 1; fi
migration=2026_12_20_120000_create_mgg_records.php
paths=("app/Http/Controllers/Api/CommunityController.php" "database/migrations/$migration" "routes/mygateguard.php")
for dest in "${paths[@]}"; do
  php -l "$src/${dest##*/}"
  if [[ -f "$dest" ]] && ! cmp -s "$src/${dest##*/}" "$dest"; then echo "Existing file differs: $dest. No files changed."; exit 1; fi
done
backup="$(mktemp -d storage/mgg-backup.XXXXXX)"
cp routes/web.php "$backup/web.php"
echo "Saved original routes in $backup"
for dest in "${paths[@]}"; do
  if [[ ! -e "$dest" ]]; then cp "$src/${dest##*/}" "$dest"; fi
done
if ! grep -Fq "mygateguard.php" routes/web.php; then
  printf "\nrequire __DIR__ . '/mygateguard.php';\n" >> routes/web.php
fi
php -l routes/web.php
php artisan route:clear
php artisan route:list --path=api/client
echo "Check that /desk and /member routes appear. Next run from the API directory:"
echo "php artisan migrate --path=database/migrations/$migration"
