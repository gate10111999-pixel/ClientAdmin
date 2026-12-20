# MYGateGuard • Client Admin

This is a separate React + TypeScript project based on the earlier Client Admin login. Keep your current ClientAdmin folder while testing. The browser title, sign-in, logo, dashboard and npm package are renamed. Existing database names, Laravel classes, session keys and routes stay compatible.

## 1. Local Laravel setup on macOS

Use the existing multi-database Onboarding + Access backend with MySQL, gateflow_clients.access_version, GateflowTenant and GateflowClientSessionController. The older single-database login demo is incompatible. Verify the Access migration ran with php artisan migrate:status. Use your development database and back it up. Avoid production until tested.

Open Terminal in this extracted MYGateGuard folder. Type bash install-api.sh followed by a space, drag your Laravel folder from Finder into Terminal and press Return. Example with sibling folders:

    bash install-api.sh ../gateflow-api

The script checks source files, backs up routes/web.php inside storage and copies three files. It does not change database contents. For manual setup copy backend/CommunityController.php into app/Http/Controllers/Api, the dated file into database/migrations and mygateguard.php into routes. Add the following once inside PHP at the end of routes/web.php outside other route groups.

    require __DIR__ . '/mygateguard.php';

From your Laravel folder (contains artisan), confirm the routes and migrate only the new table.

    php artisan route:list --path=api/client
    php artisan migrate --path=database/migrations/2026_12_20_120000_create_mgg_records.php
    php artisan serve

## 2. Frontend in a second Terminal

Open the extracted MYGateGuard directory containing package.json. Use Node 22.12+ or 24. Stop any older dev server on 5174.

    npm ci
    npm run dev

Open http://localhost:5174 and sign in with your existing Client Admin. Vite proxies to http://127.0.0.1:8000. Keep SESSION_DOMAIN=null locally. Use independent browser profiles for admin and member testing. Run npm run build to type-check and bundle.

## 3. Check the features

Select All users → Add user. Choose Security guard and enter gate/shift, or Resident and enter block/flat. Enter a unique email, international phone number and a unique password. No email or SMS is sent. Assignments are text fields. The directory covers members created through this module. The tenant users table stores login accounts. The central mgg_records table stores encrypted details and client-scoped activity. Retain APP_KEY. Test with fictional data.

For member API testing use a separate cookie jar. Get /sanctum/csrf-cookie first, send the URL-decoded XSRF-TOKEN cookie in X-XSRF-TOKEN for POST requests with Accept application/json, and retain session cookies. POST /api/client/member/login with client_id (numeric ID in header), email and password. GET /api/client/member/profile returns SECURITY or RESIDENT. POST /api/client/member/logout ends the session. This is a session API. Member apps and member login screens are outside this admin project.

Verify a member cannot access GET /api/client/desk. Disable the member from All users and confirm their previous profile request now returns 401. Re-enable and sign in again. Confirm a different client cannot see or update the first client's records.

Visitors are manual check-ins and check-outs. Incidents and maintenance are open/resolve registers. Notices are drafts only. Reports export the filtered records as CSV. Activity entries include changes and creation records with current status. There are no push approvals, billing, notice delivery or immutable audit logs. The dashboard loads all records on refresh, intended for pilot testing. Before larger deployment add pagination, account recovery and invitation flows, HTTPS and production session configuration.

To remove the module, remove its require line, clear the Laravel route cache and remove only the files you added. Keep the migration and data until backed up and reviewed. Removing the UI does not delete member accounts.
